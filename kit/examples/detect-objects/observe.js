// One object observation with ordered pages and its annotated JPEG.
(function (root) {
  'use strict';
  const camera = 'board-left';
  const threshold = 0.75;

  async function observe(sdk, guard) {
    const catalog = await sdk.device.getCapabilities();
    guard();
    const items = catalog && Array.isArray(catalog.capabilities) ? catalog.capabilities : [];
    const available = (name, method) => items.find(item => item && item.name === name
      && item.available === true && Array.isArray(item.actions) && item.actions.includes(method));
    const detect = available('vision.detectObjects', 'vision.detectObjects');
    const paging = available('vision.observationPage', 'vision.getObservationPage');
    const preview = available('vision.observationPreview', 'vision.getObservationPreview');
    const options = detect && detect.options;
    const range = options && options.scoreThreshold;
    if (!range || !(threshold >= range.minimum && threshold <= range.maximum)
        || !Array.isArray(options.cameras) || !options.cameras.includes(camera)
        || options.coordinateFrame !== 'projected-pixel' || options.pageSize !== 4 || !paging || !preview
        || (preview.options && Array.isArray(preview.options.modes)
            && !preview.options.modes.includes('annotated'))) {
      throw new Error('设备没有兼容的单帧目标检测能力');
    }
    const frame = await sdk.invoke('vision.detectObjects', {camera, scoreThreshold:threshold});
    guard();
    if (!frame || frame.camera !== camera || frame.coordinateFrame !== 'projected-pixel'
        || frame.scope !== 'projected-full' || frame.motionEligible !== false
        || !/^[a-f0-9]{32}$/.test(frame.observationId || '')
        || !Number.isInteger(frame.width) || !Number.isInteger(frame.height)
        || frame.width < 1 || frame.height < 1 || frame.width > 4096 || frame.height > 4096
        || !Number.isInteger(frame.candidateCount) || frame.candidateCount < 0 || frame.candidateCount > 300
        || frame.pageSize !== 4 || frame.pageCount !== Math.ceil(frame.candidateCount / 4)
        || frame.previewAvailable !== true) throw new Error('目标观察无效');

    const labels = [];
    for (let index = 0; index < frame.pageCount; index += 1) {
      const page = await sdk.invoke('vision.getObservationPage', {observationId:frame.observationId, pageIndex:index});
      guard();
      if (!page || page.observationId !== frame.observationId || page.pageIndex !== index
          || page.pageCount !== frame.pageCount || !Array.isArray(page.candidates)
          || page.candidates.length !== Math.min(4, frame.candidateCount - index * 4)) {
        throw new Error('检测分页与观察身份不一致');
      }
      page.candidates.forEach((item, offset) => {
        const box = item && item.bbox;
        if (!item || typeof item.className !== 'string' || !item.className || item.className.length > 100
            || item.detectionIndex !== index * 4 + offset || item.motionEligible !== false
            || !Number.isFinite(item.confidence) || item.confidence < 0 || item.confidence > 1
            || !Array.isArray(box) || box.length !== 4
            || !box.every((value, axis) => Number.isFinite(value) && value >= 0
                && value <= (axis % 2 ? frame.height : frame.width))
            || box[0] >= box[2] || box[1] >= box[3]) throw new Error('检测框无效');
        labels.push('#' + (item.detectionIndex + 1) + ' ' + item.className + ' ' + Math.round(item.confidence * 100) + '%');
      });
    }
    const reply = await sdk.invoke('vision.getObservationPreview', {observationId:frame.observationId, mode:'annotated'});
    guard();
    const resource = reply && reply.resource;
    if (!resource || resource.mimeType !== 'image/jpeg' || resource.width !== frame.width
        || resource.height !== frame.height || !root.DeviceSdk.isImageUri(resource.uri)) {
      throw new Error('标注图资源无效');
    }
    return {id:frame.observationId, previewId:reply.observationId === undefined
      ? frame.observationId : reply.observationId, uri:resource.uri, width:resource.width,
      height:resource.height, labels};
  }

  root.VisionSampleConfig = {observe, exampleLabel:'棋子', emptyText:'本帧未检测到目标'};
}(window));
