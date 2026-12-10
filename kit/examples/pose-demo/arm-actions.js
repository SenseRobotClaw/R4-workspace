/* 使用已校验的 COCO-17 关键点识别四种双臂动作，并按采集时间确认。 */
(function (root) {
  'use strict';
  const names = {left: '左移', right: '右移', rotate: '旋转', drop: '落底'};
  const settings = {
    minScore: 0.45,
    minShoulderRatio: 0.05,
    levelAngle: 20,
    straightElbow: 155,
    neutralMs: 120,
    wristGraceMs: 200,
    moveMs: 150,
    startRepeatMs: 320,
    repeatMs: 180,
    rotateMs: 220,
    dropMs: 250,
    maxGapMs: 350
  };

  function visible(point) { return point && point[2] >= settings.minScore; }

  // 双肩的像素距离用来比较大小，避免伸展手臂改变选人结果。
  function selectPlayer(detections, frameWidth) {
    const people = detections.filter(person => person.score > 0.70);
    if (people.length === 0) {
      return {people, person: null, reason: detections.length ? '人体置信度不足，请正对相机' : '未检测到人体'};
    }
    if (people.length === 1) return {people, person: people[0], reason: ''};

    let person = null;
    let widest = frameWidth * settings.minShoulderRatio;
    for (const candidate of people) {
      const [left, right] = candidate.keypoints.slice(5, 7);
      if (!visible(left) || !visible(right)) continue;
      const width = Math.hypot(left[0] - right[0], left[1] - right[1]);
      if (width < widest || (width === widest && person)) continue;
      person = candidate;
      widest = width;
    }
    return {people, person, reason: person ? '' : '未看清双肩，无法选定玩家'};
  }

  function angle(ax, ay, bx, by) {
    const length = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (!length) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / length))) * 180 / Math.PI;
  }

  // 将肩肘腕换算成以图像水平线为基准、以肩宽为单位的单臂特征。
  function measure(shoulder, elbow, wrist, width, outward) {
    const dx = (wrist[0] - shoulder[0]) / width;
    const dy = (wrist[1] - shoulder[1]) / width;
    const bend = angle(shoulder[0] - elbow[0], shoulder[1] - elbow[1],
      wrist[0] - elbow[0], wrist[1] - elbow[1]);
    const level = Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI;
    return {
      wrist, elbow, bend,
      horizontal: dx * outward >= 0.65 && level <= settings.levelAngle,
      relaxed: dy >= 0.50 && wrist[1] - elbow[1] >= 0.12 * width
    };
  }

  // 双手在各自一侧向胸前收拢，保留手腕间距以便相机同时看清。
  function chestDrop(left, right, center, shoulderY, width, side) {
    const leftX = (left.wrist[0] - center) * side / width;
    const rightX = (center - right.wrist[0]) * side / width;
    const leftIn = (left.elbow[0] - left.wrist[0]) * side / width;
    const rightIn = (right.wrist[0] - right.elbow[0]) * side / width;
    const high = (Math.min(left.wrist[1], right.wrist[1]) - shoulderY) / width;
    const low = (Math.max(left.wrist[1], right.wrist[1]) - shoulderY) / width;
    if (Math.max(Math.abs(leftX), Math.abs(rightX)) > 0.60 ||
        (Math.min(leftIn, rightIn) < 0.08 && (high > 0.92 || low < 0.08))) return null;
    if (high < 0.08) return result(null, '落底：手太高，请收至胸前');
    if (low > 0.92) return result(null, '落底：手太低，请抬至胸前');
    if (Math.min(leftX, rightX) < 0.055 || leftX + rightX < 0.16) {
      return result(null, '落底：双手太近，请分开约一拳');
    }
    if (leftX + rightX > 0.68) return result(null, '落底：双手太远，请向胸前合拢');
    if (Math.min(leftIn, rightIn) < 0.18) {
      return result(null, '落底：请弯曲双肘，让双手向内收拢');
    }
    return result('drop', '');
  }

  function raised(arm, center, eyesY, width, outward) {
    return (arm.wrist[0] - center) * outward >= 0.15 * width &&
      eyesY - arm.wrist[1] >= 0.20 * width && arm.elbow[1] - arm.wrist[1] >= 0.12 * width;
  }

  function result(action, reason, neutral, unreliable, wristsMissing) {
    return {action, reason, neutral: !!neutral, unreliable: !!unreliable, wristsMissing: !!wristsMissing};
  }

  // 单帧只给出候选和拒绝原因。多人或关键点不可用时不选人、不猜测动作。
  function classify(people, frameWidth, playerXDirection) {
    if (!people.length) return result(null, '未检测到人体', false, true);
    if (people.length !== 1) return result(null, '画面中有多人，请单人入镜', false, true);
    const points = people[0].keypoints;
    const missing = ['左肩', '右肩', '左肘', '右肘', '左腕', '右腕']
      .filter((label, i) => !visible(points[i + 5]));
    if (missing.length) {
      const wristsMissing = missing.every(label => label === '左腕' || label === '右腕');
      return result(null, '未看清' + missing.join('、'), false, true, wristsMissing);
    }

    const [leftShoulder, rightShoulder, leftElbow, rightElbow, leftWrist, rightWrist] = points.slice(5, 11);
    const dx = leftShoulder[0] - rightShoulder[0];
    const width = Math.hypot(dx, leftShoulder[1] - rightShoulder[1]);
    if (width < frameWidth * settings.minShoulderRatio || Math.abs(dx) < 0.8 * width) {
      return result(null, '请正对相机，确保双肩清晰入镜', false, true);
    }
    const side = Math.sign(dx);
    const center = (leftShoulder[0] + rightShoulder[0]) / 2;
    const shoulderY = (leftShoulder[1] + rightShoulder[1]) / 2;
    const left = measure(leftShoulder, leftElbow, leftWrist, width, side);
    const right = measure(rightShoulder, rightElbow, rightWrist, width, -side);
    if (left.relaxed && right.relaxed) return result(null, '双臂已放下', true);
    const bothAboveShoulders = Math.max(leftWrist[1], rightWrist[1]) < shoulderY - 0.25 * width;
    if (bothAboveShoulders) {
      if (![points[1], points[2]].every(visible)) return result(null, '未看清双眼，无法确认举过头顶');
      const eyesY = (points[1][1] + points[2][1]) / 2;
      return raised(left, center, eyesY, width, side) && raised(right, center, eyesY, width, -side)
        ? result('rotate', '') : result(null, '请将双手举过头顶并向两侧分开');
    }
    // 与游戏一致，根据平伸方向和采集端的横坐标约定确定玩家左右。
    if (left.horizontal && right.relaxed) return horizontalResult(left, side * playerXDirection);
    if (right.horizontal && left.relaxed) return horizontalResult(right, -side * playerXDirection);
    if (left.horizontal || right.horizontal) return result(null, '横移时请放下另一只手臂');
    return chestDrop(left, right, center, shoulderY, width, side) ||
      result(null, '未匹配四个动作，请按示意调整手臂');
  }

  function horizontalResult(arm, playerDirection) {
    const isLeft = playerDirection < 0;
    return arm.bend >= settings.straightElbow
      ? result(isLeft ? 'left' : 'right', '') : result(null, (isLeft ? '左' : '右') + '肘尚未伸直');
  }

  // 每路摄像头会话独立计时。重置后等待自然站姿，只有连续有效帧可以完成确认。
  function create() {
    let previous = null;
    let neutralSince = null;
    let wristMissingSince = null;
    let armed = false;
    let locked = false;
    let candidate = null;
    let candidateSince = 0;
    let nextRepeat = null;

    function reset() {
      previous = null;
      neutralSince = null;
      wristMissingSince = null;
      armed = false;
      locked = false;
      candidate = null;
      nextRepeat = null;
    }

    function observe(pose, capturedAtMs) {
      // 时间跳变中断候选，也要求玩家重新放下双臂。
      if (previous !== null && (capturedAtMs <= previous || capturedAtMs - previous > settings.maxGapMs)) reset();
      previous = capturedAtMs;
      if (wristMissingSince !== null && capturedAtMs - wristMissingSince > settings.wristGraceMs) {
        armed = false;
        wristMissingSince = null;
      }
      if (!pose.wristsMissing) wristMissingSince = null;
      if (!pose.action) {
        candidate = null;
        nextRepeat = null;
        if (!pose.neutral) {
          neutralSince = null;
          // 仅保留已取得的资格。丢腕帧仍会清除候选计时，也不能解锁单发动作。
          if (pose.wristsMissing && armed && !locked) {
            if (wristMissingSince === null) wristMissingSince = capturedAtMs;
            return {confirmed: null, reason: pose.reason + ' · 暂时保留复位'};
          }
          if (pose.unreliable) armed = false;
          return {confirmed: null, reason: pose.reason};
        }
        if (neutralSince === null) neutralSince = capturedAtMs;
        if (capturedAtMs - neutralSince >= settings.neutralMs) {
          armed = true;
          locked = false;
        }
        return {confirmed: null, reason: armed && !locked ? pose.reason : '请继续保持双臂放下'};
      }

      neutralSince = null;
      if (!armed || locked) {
        return {confirmed: null, reason: locked ? '已触发一次，请放下双臂后再做' : '请先放下双臂'};
      }
      if (candidate !== pose.action) {
        candidate = pose.action;
        candidateSince = capturedAtMs;
        nextRepeat = null;
      }
      const repeat = candidate === 'left' || candidate === 'right';
      const first = nextRepeat === null;
      const holdMs = repeat ? settings.moveMs : candidate === 'drop' ? settings.dropMs : settings.rotateMs;
      const due = first ? candidateSince + holdMs : nextRepeat;
      if (capturedAtMs < due) {
        const waiting = candidate === 'drop' ? '落底：请保持双手合拢约 250 毫秒' : '请保持姿势，等待确认';
        return {confirmed: null, reason: first ? waiting : '保持平举，等待下一次横移'};
      }
      if (repeat) nextRepeat = capturedAtMs + (first ? settings.startRepeatMs : settings.repeatMs);
      else locked = true;
      return {confirmed: candidate, reason: ''};
    }
    return {observe, reset};
  }

  const api = {names, selectPlayer, classify, create};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArmActions = api;
}(this));
