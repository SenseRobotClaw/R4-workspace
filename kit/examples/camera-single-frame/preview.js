// One JPEG preview operation. The caller supplies image decoding and the visibility guard.
(function (root) {
  'use strict';

  function error(code) {
    return Object.assign(new Error(code), {code: code});
  }

  function capability(items, name, action) {
    var item = items.find(function (entry) { return entry && entry.name === name; });
    if (!item || item.available !== true ||
        !Array.isArray(item.actions) || item.actions.indexOf(action) < 0) {
      throw error('UNAVAILABLE');
    }
    return item.options || {};
  }

  function readOptions(catalog) {
    var items = catalog && catalog.capabilities;
    if (!Array.isArray(items)) throw error('INVALID_RESPONSE');
    var open = capability(items, 'camera.open', 'camera.open');
    var frame = capability(items, 'camera.previewFrame', 'camera.getPreviewFrame');
    capability(items, 'camera.status', 'camera.getStatus');
    capability(items, 'camera.previewStart', 'camera.startPreview');
    capability(items, 'camera.close', 'camera.close');
    if (frame.transport !== 'jpeg-poll' || !Number.isInteger(frame.maxWaitMs) ||
        frame.maxWaitMs < 1 || !Array.isArray(open.cameras)) throw error('UNAVAILABLE');
    var camera = open.cameras.find(function (value) { return typeof value === 'string' && value; });
    if (!camera) throw error('UNAVAILABLE');
    return {camera: camera, waitMs: Math.min(500, frame.maxWaitMs)};
  }

  // Store the acquired ID before validating the rest of its response so it can be closed.
  async function read(sdk, decode, active) {
    var options = readOptions(await sdk.invoke('device.getCapabilities', {}));
    if (!active()) throw error('INACTIVE');
    var status = await sdk.invoke('camera.getStatus', {});
    if (!status || typeof status.sessionActive !== 'boolean') throw error('INVALID_RESPONSE');
    if (status.sessionActive) throw error('BUSY');
    if (!active()) throw error('INACTIVE');

    var sessionId;
    try {
      var opened = await sdk.invoke('camera.open', {camera: options.camera});
      if (!opened || typeof opened.sessionId !== 'string' || !opened.sessionId) {
        throw error('OPEN_UNKNOWN');
      }
      sessionId = opened.sessionId;
      if (!active()) throw error('INACTIVE');
      if (opened.state === 'opened') {
        var started = await sdk.invoke('camera.startPreview', {sessionId: sessionId});
        if (!started || started.state !== 'previewing' || started.previewing !== true) {
          throw error('INVALID_RESPONSE');
        }
      } else if (opened.state !== 'previewing') {
        throw error('INVALID_RESPONSE');
      }
      if (!active()) throw error('INACTIVE');
      var frame = await sdk.invoke('camera.getPreviewFrame', {
        sessionId: sessionId, waitMs: options.waitMs
      });
      if (!active()) throw error('INACTIVE');
      var resource = frame && frame.resource;
      if (!resource || resource.mimeType !== 'image/jpeg' ||
          typeof resource.uri !== 'string' || !resource.uri ||
          !Number.isInteger(resource.width) || resource.width < 1 ||
          !Number.isInteger(resource.height) || resource.height < 1) throw error('INVALID_RESPONSE');
      return await decode(resource);
    } catch (failure) {
      if (!sessionId && (!failure || failure.code !== 'BUSY')) {
        // An open request may have been accepted without returning its session ID.
        throw error('OPEN_UNKNOWN');
      }
      throw failure;
    } finally {
      if (typeof sessionId === 'string' && sessionId) {
        try {
          var closed = await sdk.invoke('camera.close', {sessionId: sessionId});
          if (!closed || closed.state !== 'closed') throw error('INVALID_RESPONSE');
        } catch (failure) {
          throw error('CLOSE_UNKNOWN');
        }
      }
    }
  }

  if (typeof module === 'object') module.exports = {read: read};
  else root.CameraSingleFrame = {read: read};
}(typeof window === 'undefined' ? this : window));
