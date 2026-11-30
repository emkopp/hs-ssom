// CloudFront Function, run on each request to the web files (viewer request).
// The single-page app handles its own page paths, so a path that is not a file is served
// index.html. API paths are never changed.
//
// CloudFront Functions cannot use import or export. The tests in
// scripts/tests/delivery.test.ts load this file as plain script.
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri === '/api' || uri.startsWith('/api/')) {
    return request;
  }

  var lastSegment = uri.substring(uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
