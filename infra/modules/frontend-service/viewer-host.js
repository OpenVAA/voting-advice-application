// Writes the viewer's Host into x-forwarded-host, replacing whatever the viewer sent under that name; a request with no Host leaves with no such header. The origin can trust the header because the load balancer refuses every request that lacks the origin secret, which only the distribution adds.
function handler(event) {
  var request = event.request;
  var host = request.headers.host;
  if (host && host.value) {
    request.headers['x-forwarded-host'] = { value: host.value };
  } else {
    delete request.headers['x-forwarded-host'];
  }
  return request;
}
