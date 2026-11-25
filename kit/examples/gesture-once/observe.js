// One annotated gesture observation using the public SDK.
(function (root) {
  'use strict';
  const labels = {Rock:'石头', Paper:'布', Scissors:'剪刀', Other:'其他'};
  const camera = 'board-left';

  async function observe(sdk, guard) {
    const catalog = await sdk.device.getCapabilities();
    guard();
    const items = catalog && Array.isArray(catalog.capabilities) ? catalog.capabilities : [];
    const available = (name, method) => items.find(item => item && item.name === name
      && item.available === true && Array.isArray(item.actions) && item.actions.includes(method));
    const gesture = available('vision.recognizeGestures', 'vision.recognizeGestures');
    const preview = available('vision.observationPreview', 'vision.getObservationPreview');
    if (!gesture || !preview || !gesture.options || !Array.isArray(gesture.options.cameras)
        || !gesture.options.cameras.includes(camera) || gesture.options.visualizationAvailable !== true
        || gesture.options.coordinateFrame !== 'projected-pixel'
        || (preview.options && Array.isArray(preview.options.modes)
            && !preview.options.modes.includes('annotated'))) {
      throw new Error('设备没有同帧手势标注能力');
    }
    const frame = await sdk.invoke('vision.recognizeGestures', {camera, includeVisualization:true});
    guard();
    if (!frame || frame.camera !== camera || frame.coordinateFrame !== 'projected-pixel'
        || !/^[a-f0-9]{32}$/.test(frame.observationId || '') || frame.previewAvailable !== true
        || !Array.isArray(frame.hands) || frame.hands.length > 4
        || frame.hands.some(hand => !hand || typeof hand.valid !== 'boolean'
          || (hand.valid && !Object.prototype.hasOwnProperty.call(labels, hand.gesture)))) {
      throw new Error('手势观察无效');
    }
    const reply = await sdk.invoke('vision.getObservationPreview', {observationId:frame.observationId, mode:'annotated'});
    guard();
    const resource = reply && reply.resource;
    if (!resource || resource.mimeType !== 'image/jpeg' || resource.width !== frame.width
        || resource.height !== frame.height || !Number.isInteger(resource.width) || !Number.isInteger(resource.height)
        || resource.width < 1 || resource.height < 1 || resource.width > 4096 || resource.height > 4096
        || !root.DeviceSdk.isImageUri(resource.uri)) throw new Error('标注图资源无效');
    return {id:frame.observationId, previewId:reply.observationId === undefined
      ? frame.observationId : reply.observationId, uri:resource.uri, width:resource.width,
      height:resource.height, labels:frame.hands.filter(hand => hand.valid).map(hand => labels[hand.gesture])};
  }

  root.VisionSampleConfig = {observe, exampleLabel:'剪刀', emptyText:'本帧未识别到手势'};
}(window));
