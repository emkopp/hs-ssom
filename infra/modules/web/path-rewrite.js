// CloudFront Function, run on each request to the web files (viewer request).
// When the site has a main address of its own, a request for any other host is sent there.
// The single-page app handles its own page paths, so a path that is not a file is served
// index.html. API paths are never redirected or changed.
//
// MAIN_HOST is the main address's host name, or empty. main.tf puts the line that sets it
// ahead of this file.
//
// CloudFront Functions cannot use import or export. The tests in
// scripts/tests/delivery.test.ts load this file as plain script.

/* global MAIN_HOST */
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri === '/api' || uri.startsWith('/api/')) {
    return request;
  }

  if (typeof MAIN_HOST === 'string' && MAIN_HOST && request.headers.host.value !== MAIN_HOST) {
    // Temporary (302), so browsers do not remember it for good and the way back works.
    var location = 'https://' + MAIN_HOST + uri + queryString(request.querystring);
    return {
      statusCode: 302,
      statusDescription: 'Found',
      headers: { location: { value: location } },
    };
  }

  var lastSegment = uri.substring(uri.lastIndexOf('/') + 1);
  if (lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}

// The event gives the query string only in parts. Names and values are put back as given.
// A repeated name lists every value, the first included, in multiValue.
function queryString(parts) {
  var pairs = [];
  Object.keys(parts).forEach(function (name) {
    (parts[name].multiValue || [parts[name]]).forEach(function (item) {
      pairs.push(item.value === '' ? name : name + '=' + item.value);
    });
  });
  return pairs.length ? '?' + pairs.join('&') : '';
}
