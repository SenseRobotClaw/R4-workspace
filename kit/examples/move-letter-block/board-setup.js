/* 使用公开棋类视觉核对现场 go-13，再同步机械臂配置。配置操作不移动机械臂。 */
(function (root) {
  'use strict';

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function capability(info, action) {
    return info.capabilities.find(function (item) {
      return item.available === true && Array.isArray(item.actions) && item.actions.indexOf(action) !== -1;
    });
  }

  async function prepare(sdk, guard, progress) {
    var info = await sdk.device.getCapabilities();
    guard();
    check(info && Array.isArray(info.capabilities), '设备能力目录无效');
    ['visionControl.initialize', 'visionControl.classify', 'visionControl.locate',
      'visionControl.release', 'arm.getStatus', 'arm.setBoardMode'].forEach(function (action) {
      check(capability(info, action), '缺少棋盘准备接口 ' + action);
    });
    var modes = capability(info, 'arm.setBoardMode').options;
    check(modes && Array.isArray(modes.modes) && modes.modes.indexOf(1) !== -1, '设备未公告 13 路配置');
    var init = capability(info, 'visionControl.initialize').options;
    check(init && Array.isArray(init.profiles) && init.profiles.some(function (p) {
      return p.gameType === 'go' && p.profile === 'go-13';
    }), '设备未公告 go-13 视觉规格');
    var session;
    var failure;
    try {
      progress('正在建立棋盘视觉会话');
      var opened = await sdk.invoke('visionControl.initialize', {gameType: 'go', profile: 'go-13'});
      check(opened && typeof opened.sessionId === 'string' && opened.sessionId, '视觉会话无效');
      session = opened.sessionId;
      guard();
      check(opened.ready === true && opened.rows === 13 && opened.cols === 13, '视觉初始化规格不匹配');
      progress('正在识别实物棋盘');
      var classified = await sdk.invoke('visionControl.classify', {sessionId: session});
      guard();
      check(classified && classified.sessionId === session && classified.detected === true,
        '未检测到实物棋盘');
      check(classified.rows === 13 && classified.cols === 13
        && ['go', 'gomoku'].indexOf(classified.gameType) !== -1, '现场棋盘不是当前已支持的 13 路规格');
      progress('正在定位棋盘轮廓');
      var located = await sdk.invoke('visionControl.locate', {sessionId: session});
      guard();
      check(located && located.sessionId === session && located.profile === 'go-13'
        && located.gameType === 'go' && Array.isArray(located.corners) && located.corners.length === 8
        && located.corners.every(function (point) {
          return Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);
        }), '棋盘轮廓定位失败');
    } catch (error) {
      failure = error;
    } finally {
      if (session) {
        try {
          var released = await sdk.invoke('visionControl.release', {sessionId: session});
          check(released && released.sessionId === session && released.released === true, '视觉会话未释放');
        } catch (error) {
          failure = failure || error;
        }
      }
    }
    if (failure) throw failure;
    guard();
    progress('正在核对机械臂棋盘配置');
    var before = await sdk.invoke('arm.getStatus', {});
    guard();
    check(before && before.connected === true && before.board
      && ['moving', 'error', 'offline'].indexOf(before.state) === -1, '机械臂当前状态不可配置');
    if (before.board.mode !== 1) {
      var changed = await sdk.invoke('arm.setBoardMode', {boardMode: 1, confirm: true});
      guard();
      check(changed && changed.completed === true && changed.board && changed.board.mode === 1,
        '机械臂配置未确认');
    }
    var after = await sdk.invoke('arm.getStatus', {});
    guard();
    check(after && after.connected === true && after.board && after.board.mode === 1
      && after.board.xMax === 12 && after.board.yMax === 12, '机械臂配置回读不一致');
    return {profile: 'go-13', rows: 13, cols: 13, boardMode: after.board.mode,
      worldTransferAvailable: after.worldTransfer && after.worldTransfer.available === true,
      worldTransferFrame: after.worldTransfer && after.worldTransfer.frame};
  }

  root.LetterBoardSetup = {prepare: prepare};
}(typeof window !== 'undefined' ? window : globalThis));
