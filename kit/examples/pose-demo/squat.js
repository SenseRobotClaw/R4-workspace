/* 用实时 COCO-17 眼耳点判断浅蹲，不参与双臂动作选择。 */
(function (root) {
  'use strict';
  const squatLine = 0.50;
  const standingLine = 0.47;

  // COCO-17 索引 1–4 分别是左右眼和左右耳。
  function measure(frame, people) {
    if (people.length !== 1 || !(people[0].score > 0.70)) return [];
    return people[0].keypoints.slice(1, 5)
      .filter(point => point && point[2] >= 0.45)
      .map(point => point[1] / frame.height);
  }

  function create() {
    let lastAt;
    let previous;
    let ready = false;
    let confirmedDown = false;

    function interrupt() {
      lastAt = undefined;
      previous = undefined;
      confirmedDown = false;
    }

    function reset() {
      interrupt();
      ready = false;
    }

    // 落底要求完整有效的关键点。丢点时可展示上次确认的浅蹲状态。
    function observe(frame, people) {
      const at = frame.capturedMonotonicMs;
      if (lastAt !== undefined && (at <= lastAt || at - lastAt >= 800)) interrupt();
      lastAt = at;
      const head = measure(frame, people);
      const positions = head.length >= 2 ? head : null;
      const standing = !!positions && positions.every(y => y <= standingLine);
      const down = !!positions && positions.every(y => y > squatLine);
      const state = standing ? 'standing' : down ? 'down' : 'unknown';
      const rearmed = !ready && standing && previous === 'standing';
      const confirmed = ready && down && previous === 'down';
      previous = state;
      if (rearmed) ready = true;
      if (confirmed) {
        ready = false;
        confirmedDown = true;
      }

      const trackingLost = confirmedDown && !positions && people.length === 1
        && !head.some(y => y <= squatLine);
      if (!down && !trackingLost) confirmedDown = false;

      const reason = confirmed ? '浅蹲落底' : trackingLost ? '浅蹲追踪中断，头部关键点不足' :
        rearmed ? '站直复位' : !positions ? '请正对相机，至少两个眼耳点入镜' :
          down && confirmedDown ? '浅蹲保持中' : !ready ? '等待站直' :
            down ? '浅蹲候选，继续保持' : standing ? '站姿已就绪' : '头部关键点须低于画面中线';
      return {down, trackingLost, confirmed, rearmed, reason, positions};
    }

    return {observe, interrupt, reset};
  }

  const api = {create, squatLine};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SquatProbe = api;
}(this));
