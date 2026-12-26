// Keep the real CLI and provider parsers, with no network requests.
globalThis.fetch = async (input) => {
  const url = new URL(input);
  if (url.hostname === 'api.search.brave.com') return new Response(null, { status: 401 });
  if (url.hostname !== 'api.duckduckgo.com') throw new Error('Unexpected provider');
  return Response.json({
    Heading: `Fixture for ${url.searchParams.get('q')}`,
    AbstractText: 'Local search fixture',
    AbstractURL: 'https://example.com/result',
  });
};
