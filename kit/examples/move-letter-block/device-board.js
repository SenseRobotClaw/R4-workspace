(function (root) {
  'use strict';

  // Published go_x13 remap. Visual X increases rightward while arm-world X increases leftward.
  const width = 1646, height = 1084, pitchX = 70.42138, pitchY = 73.62187999;
  const mmX = 20.353, mmY = 21.278;
  const [tx, ty] = root.LetterTask.target;
  const targetPixel = [400 + tx * pitchX, 100 + ty * pitchY];
  const target = {x: (12 - tx) * mmX, y: ty * mmY};
  const minimumConfidence = 0.7;
  const targetTolerance = Math.min(mmX, mmY) / 4;
  const contains = (values, value) => Array.isArray(values) && values.includes(value);

  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function geometry(summary) {
    const p = summary.projection;
    const m = p && p.mapping;
    const z = summary.gameZone;
    check(p && p.name === 'libvision-remap' && p.width === width && p.height === height
      && m && /^[0-9a-f]{64}$/.test(m.id) && m.inputFrame === 'projected-pixel'
      && m.plane === 'board' && m.heightMm === -5 && m.motionEligible === false
      && z && ['survival-remap-candidate', 'survival-remap-1046x1084-candidate'].includes(z.profile)
      && JSON.stringify(z.pixelRect) === '[300,0,1346,1084]', '当前棋盘视觉映射不受支持。');
    return m;
  }

  function fresh(summary) {
    const age = Date.now() - summary.capturedAtMs;
    check(Number.isFinite(age) && age >= 0 && age <= 5000, '棋面观察已过期。');
  }

  function candidate(item, mapping) {
    const p = item.planarPosition;
    const b = item.projectedBox;
    check(b && [b.x, b.y, b.width, b.height].every(Number.isFinite)
      && b.x >= 0 && b.y >= 0 && b.width > 0 && b.height > 0
      && b.x + b.width <= 1.001 && b.y + b.height <= 1.001, '无法确认候选占用范围。');
    const bounds = [b.x * width, b.y * height, (b.x + b.width) * width, (b.y + b.height) * height];
    const occupied = bounds[0] < targetPixel[0] + pitchX / 2 && bounds[2] > targetPixel[0] - pitchX / 2
      && bounds[1] < targetPixel[1] + pitchY / 2 && bounds[3] > targetPixel[1] - pitchY / 2;
    check(p && typeof p.outsideBoard === 'boolean', '无法确认候选是否位于棋盘上。');
    if (p.outsideBoard) {
      const outside = bounds[2] < 400 || bounds[0] > 400 + 12 * pitchX
        || bounds[3] < 100 || bounds[1] > 100 + 12 * pitchY;
      return {occupied, outside};
    }
    const a = p.armWorld;
    const xy = p.projectedPixel;
    check(!item.positionError && p.mappingId === mapping.id && p.motionEligible === false && a && a.frame === 'arm-world'
      && a.unit === 'mm' && a.z === mapping.heightMm && [a.x, a.y].every(Number.isFinite)
      && Array.isArray(xy) && xy.length === 2 && xy.every(Number.isFinite)
      && Math.abs(xy[0] - item.centerX * width) < .01 && Math.abs(xy[1] - item.centerY * height) < .01
      && Math.abs(a.x - (12 - (xy[0] - 400) / pitchX) * mmX) < .001
      && Math.abs(a.y - (xy[1] - 100) / pitchY * mmY) < .001
      && a.x >= 0 && a.x <= 12 * mmX && a.y >= 0 && a.y <= 12 * mmY,
    '字母块坐标与本帧棋盘映射不一致。');
    return {occupied, tile: {letter: item.letter, cell: [Math.round(12 - a.x / mmX), Math.round(a.y / mmY)],
      point: {x: a.x, y: a.y}, bounds, confidence: item.confidence}};
  }

  function create(sdk, info) {
    const capability = method => info.capabilities.find(item => item.available === true && contains(item.actions, method));
    const vision = capability('vision.observeLetters');
    const options = vision && vision.options;
    check(options && options.handDetectionAvailable === true && options.pageSize === 4
      && contains(options.cameras, 'board-left') && contains(options.letterRegions, 'full-frame')
      && capability('vision.getObservationPage'), '设备缺少字母观察、分页或手检能力。');
    const handRegion = contains(options.handRegions, 'full-frame') ? 'full-frame' : 'game-zone';
    check(contains(options.handRegions, handRegion), '设备未公告手检范围。');

    async function frame(guard) {
      const summary = await sdk.invoke('vision.observeLetters', {
        camera: 'board-left', detectHand: true, handRegion, letterRegion: 'full-frame'
      });
      guard();
      check(summary && typeof summary.observationId === 'string' && summary.observationId
        && summary.boardComplete === true && summary.letterScope === 'full-frame' && summary.pageSize === 4
        && Number.isInteger(summary.candidateCount) && summary.candidateCount >= 0 && summary.candidateCount <= 300
        && summary.pageCount === Math.ceil(summary.candidateCount / 4), '字母观察或分页信息不完整。');
      const mapping = geometry(summary);
      const tiles = [];
      let occupied = false;
      const boundary = [];
      let outsideCount = 0;
      for (let pageIndex = 0; pageIndex < summary.pageCount; pageIndex++) {
        const page = await sdk.invoke('vision.getObservationPage', {observationId: summary.observationId, pageIndex});
        guard();
        check(page && page.observationId === summary.observationId && page.pageIndex === pageIndex
          && page.pageCount === summary.pageCount && Array.isArray(page.candidates)
          && page.candidates.length === Math.min(4, summary.candidateCount - pageIndex * 4), '候选页不属于当前棋面。');
        page.candidates.forEach((item, offset) => {
          check(item && item.detectionIndex === 4 * pageIndex + offset && typeof item.letter === 'string'
            && item.letter.length > 0 && typeof item.region === 'string' && Number.isFinite(item.confidence)
            && item.confidence >= 0 && item.confidence <= 1, '识别候选无效。');
          const result = candidate(item, mapping);
          occupied = occupied || result.occupied;
          if (result.outside) outsideCount++;
          if (item.region === 'boundary') boundary.push(result);
          if (result.tile) tiles.push(result.tile);
        });
      }
      fresh(summary);
      const issues = summary.observationIssues;
      const boundaryOnly = Array.isArray(issues) && issues.length === 1 && issues[0] === 'boundary-detection'
        && boundary.length > 0;
      const trusted = summary.recognitionTrusted === true
        || (boundaryOnly && boundary.every(result => result.outside === true));
      // The central crossing can fall outside both game zones even with a full-frame detection.
      const centralBoundary = Array.isArray(issues) && issues.includes('boundary-detection')
        && issues.every(issue => issue === 'boundary-detection' || issue === 'no-detections')
        && boundary.length > 0;
      const targetTrusted = trusted || (centralBoundary && tiles.length === 1
        && boundary.every(result => result.outside === true || (result.occupied && result.tile === tiles[0]))
        && Math.hypot(tiles[0].point.x - target.x, tiles[0].point.y - target.y) <= targetTolerance);
      console.warn('R4_LETTER_OBSERVATION ' + JSON.stringify({id: summary.observationId, issues,
        trusted, occupied, outsideCount, tiles: tiles.map(tile => ({letter: tile.letter, cell: tile.cell, point: tile.point, confidence: tile.confidence}))}));
      return {id: summary.observationId, summary, mappingId: mapping.id, trusted, targetTrusted, occupied, tiles};
    }

    function stable(a, b) {
      return a.id !== b.id && a.summary.capturedAtMs < b.summary.capturedAtMs && a.mappingId === b.mappingId && a.occupied === b.occupied
        && a.tiles.length === b.tiles.length && a.tiles.every((tile, i) =>
          tile.letter === b.tiles[i].letter
          && Math.hypot(tile.point.x - b.tiles[i].point.x, tile.point.y - b.tiles[i].point.y) <= 2);
    }

    return {
      verified(before, after) {
        const tile = after.tiles[0];
        const source = before.tiles[0].point;
        return before.mappingId === after.mappingId && after.targetTrusted
          && tile.confidence >= minimumConfidence
          && Math.hypot(tile.point.x - target.x, tile.point.y - target.y) <= targetTolerance
          && Math.hypot(tile.point.x - source.x, tile.point.y - source.y) > Math.min(mmX, mmY) / 4;
      },
      async observe(guard) {
        let first = await frame(guard);
        if (first.summary.sceneMotion === 1) first = await frame(guard);
        const next = await frame(guard);
        check(stable(first, next), '两次棋面观察不一致。');
        for (const reading of [first, next]) {
          const s = reading.summary;
          check(s.handChecked === true && s.handPresent === false && Number.isFinite(s.sceneMotion)
            && s.sceneMotion >= 0 && s.sceneMotion <= .15, '请移开手并保持棋盘静止。');
          if (reading.tiles.length === 1 && !reading.occupied) {
            check(reading.trusted && reading.tiles[0].confidence >= minimumConfidence, '来源字母识别不可靠。');
          }
          if (reading.tiles.length === 1) {
            const b = reading.tiles[0].bounds;
            const area = [Math.min(b[0], targetPixel[0] - pitchX / 2), Math.min(b[1], targetPixel[1] - pitchY / 2),
              Math.max(b[2], targetPixel[0] + pitchX / 2), Math.max(b[3], targetPixel[1] + pitchY / 2)];
            for (const r of [s.handPixelRect, s.handInferencePixelRect]) {
              check(Array.isArray(r) && r.length === 4 && r.every(Number.isFinite)
                && r[0] <= area[0] && r[1] <= area[1] && r[2] >= area[2] && r[3] >= area[3],
              '手检未覆盖来源与目标。');
            }
          }
        }
        return next;
      },
      async transfer(before, guard, dispatch) {
        const transfer = capability('arm.transferPiece');
        const opt = transfer && transfer.options;
        check(opt && contains(opt.frames, 'arm-world') && contains(opt.regions, 'board-interior')
          && capability('arm.getStatus') && capability('arm.home'), '设备未公告棋盘内复合取放和归位。');
        const status = await sdk.invoke('arm.getStatus', {});
        guard();
        const a = status && status.worldTransfer;
        check(status && status.connected === true && ['idle', 'unknown'].includes(status.state)
          && status.board && status.board.mode === 1 && status.board.xMax === 12 && status.board.yMax === 12
          && a && a.available === true && a.frame === 'arm-world' && a.unit === 'mm'
          && a.nativeReachabilityCheck === true && typeof a.adapterId === 'string' && a.adapterId
          && typeof a.robotGeometryId === 'string' && a.robotGeometryId
          && contains(a.sourceRegions, 'board-interior') && contains(a.destinationRegions, 'board-interior'),
        '机械臂状态或适配能力不允许棋盘内搬运。');
        fresh(before.summary);
        const tile = before.tiles[0];
        check(Math.hypot(tile.point.x - target.x, tile.point.y - target.y) >= Math.min(mmX, mmY) / 2,
          '字母块与目标过近。');
        dispatch();
        let result;
        let emptyPickRecovered = false;
        try {
          result = await sdk.invoke('arm.transferPiece', {frame: 'arm-world', adapterId: a.adapterId,
            from: tile.point, to: target});
        } catch (error) {
          if (error.code !== 'DEVICE_ERROR' || error.nativeCode !== 26) throw error;
          guard();
          const current = await sdk.device.getCapabilities();
          guard();
          const recovery = current && Array.isArray(current.capabilities)
            && current.capabilities.find(item => item.available === true
              && contains(item.actions, 'arm.recoverEmptyPick') && item.options
              && item.options.nativeCode === 26 && item.options.resetsJoint === true
              && item.options.homes === false);
          check(recovery, '设备未公告空吸恢复，保留当前现场。');
          const recovered = await sdk.invoke('arm.recoverEmptyPick', {});
          guard();
          check(recovered && recovered.completed === true && recovered.state === 'ready'
            && recovered.verification === 'native-empty-pick-code', '空吸恢复未确认。');
          emptyPickRecovered = true;
        }
        guard();
        if (result && result.outcome === 'empty-pick-recovered') {
          check(result.completed === false && result.homeConfirmed === true && result.ready === true,
            '设备未确认空吸后的归位与待命状态。');
          return 'empty-pick-recovered';
        }
        check(emptyPickRecovered || (result && result.completed === true && result.verification === 'required'),
          '复合取放未确认。');
        const home = await sdk.invoke('arm.home', {});
        guard();
        check(home && home.completed === true, '机械臂归位未确认。');
        if (emptyPickRecovered) return 'empty-pick-recovered';
      }
    };
  }
  root.LetterDevice = {create};
}(window));
