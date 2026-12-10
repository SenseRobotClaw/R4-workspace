/* 移植 pose-demo 的双臂规则，消费已校验的 COCO-17 关键点。 */
const TetrisArmActions = (function () {
  'use strict';
  const settings = {
    minPersonScore: 0.70,
    minScore: 0.45,
    minShoulderRatio: 0.05,
    levelAngle: 20,
    straightElbow: 155
  };

  function visible(point: PosePoint | null): point is PosePoint { return point !== null && point[2] >= settings.minScore; }
  function eligiblePeople(people: PosePerson[]) { return people.filter(person => person.score > settings.minPersonScore); }

  function angle(ax: number, ay: number, bx: number, by: number) {
    const length = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (!length) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / length))) * 180 / Math.PI;
  }

  // 将肩肘腕换算成以图像水平线为基准、以肩宽为单位的单臂特征。
  function measure(shoulder: PosePoint, elbow: PosePoint, wrist: PosePoint, width: number, outward: number) {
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

  type Arm = ReturnType<typeof measure>;

  // 双手在各自一侧向胸前收拢，保留手腕间距以便相机同时看清。
  function chestDrop(left: Arm, right: Arm, center: number, shoulderY: number, width: number, side: number) {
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

  function raised(arm: Arm, center: number, eyesY: number, width: number, outward: number) {
    return (arm.wrist[0] - center) * outward >= 0.15 * width &&
      eyesY - arm.wrist[1] >= 0.20 * width && arm.elbow[1] - arm.wrist[1] >= 0.12 * width;
  }

  function result(action: PoseAction | null, reason: string, empty = false, armsVisible = true) {
    return {action, reason, empty, armsVisible};
  }

  // 用可见双肩的像素距离比较人体大小。双臂伸展不会改变选人依据。
  function largestPerson(people: PosePerson[], frameWidth: number): PosePerson | null {
    let selected = null;
    let widest = frameWidth * settings.minShoulderRatio;
    for (const person of people) {
      const [left, right] = person.keypoints.slice(5, 7);
      if (!visible(left) || !visible(right)) continue;
      const width = Math.hypot(left[0] - right[0], left[1] - right[1]);
      if (width < widest || (width === widest && selected)) continue;
      selected = person;
      widest = width;
    }
    return selected;
  }

  function selectPlayer(eligible: PosePerson[], frameWidth: number) {
    return eligible.length === 1 ? eligible[0] : largestPerson(eligible, frameWidth);
  }

  // 单帧只给出所选玩家的候选和拒绝原因。
  function classify(people: PosePerson[], frameWidth: number, playerXDirection: PlayerXDirection) {
    if (!people.length) return result(null, '未检测到人体', true);
    const eligible = eligiblePeople(people);
    if (!eligible.length) return result(null, '人体置信度不足，请正对相机');
    const person = selectPlayer(eligible, frameWidth);
    if (!person) return result(null, '未看清双肩，无法选定玩家');
    const points = person.keypoints;
    if (points.slice(5, 11).some(point => !visible(point))) {
      return result(null, '未看清双肩、双肘或双腕', false, false);
    }

    const [leftShoulder, rightShoulder, leftElbow, rightElbow, leftWrist, rightWrist] = points.slice(5, 11) as PosePoint[];
    const dx = leftShoulder[0] - rightShoulder[0];
    const width = Math.hypot(dx, leftShoulder[1] - rightShoulder[1]);
    if (width < frameWidth * settings.minShoulderRatio || Math.abs(dx) < 0.8 * width) {
      return result(null, '请正对相机，确保双肩清晰入镜');
    }
    const side = Math.sign(dx);
    const center = (leftShoulder[0] + rightShoulder[0]) / 2;
    const shoulderY = (leftShoulder[1] + rightShoulder[1]) / 2;
    const left = measure(leftShoulder, leftElbow, leftWrist, width, side);
    const right = measure(rightShoulder, rightElbow, rightWrist, width, -side);
    if (left.relaxed && right.relaxed) return result(null, '双臂已放下', true);
    const bothAboveShoulders = Math.max(leftWrist[1], rightWrist[1]) < shoulderY - 0.25 * width;
    if (bothAboveShoulders) {
      const [, leftEye, rightEye] = points;
      if (!visible(leftEye) || !visible(rightEye)) return result(null, '未看清双眼，无法确认举过头顶');
      const eyesY = (leftEye[1] + rightEye[1]) / 2;
      return raised(left, center, eyesY, width, side) && raised(right, center, eyesY, width, -side)
        ? result('rotate', '') : result(null, '请将双手举过头顶并向两侧分开');
    }
    if (left.horizontal && right.relaxed) return horizontalResult(left, side * playerXDirection);
    if (right.horizontal && left.relaxed) return horizontalResult(right, -side * playerXDirection);
    if (left.horizontal || right.horizontal) return result(null, '横移时请放下另一只手臂');
    return chestDrop(left, right, center, shoulderY, width, side) ||
      result(null, '未匹配手臂动作，请按示意调整');
  }

  function horizontalResult(arm: Arm, playerDirection: number) {
    const isLeft = playerDirection < 0;
    return arm.bend >= settings.straightElbow
      ? result(isLeft ? 'left' : 'right', '')
      : result(null, (isLeft ? '左' : '右') + '肘尚未伸直');
  }

  return {classify, eligiblePeople, selectPlayer, visible};
}());
