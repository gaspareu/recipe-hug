// Attendre la fin de chaque écriture évite de saturer le tampon du navigateur.
function waitFor(target: EventTarget, name: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    function finish(event: Event) {
      target.removeEventListener(name, finish);
      target.removeEventListener('error', finish);
      signal.removeEventListener('abort', finish);
      if (event.type === name) resolve();
      else reject(signal.reason ?? new Error('Flux audio interrompu'));
    }
    target.addEventListener(name, finish);
    target.addEventListener('error', finish);
    signal.addEventListener('abort', finish);
  });
}

export async function streamMp3(source: MediaSource, body: ReadableStream<Uint8Array>, signal: AbortSignal) {
  if (source.readyState !== 'open') await waitFor(source, 'sourceopen', signal);
  const buffer = source.addSourceBuffer('audio/mpeg');
  const reader = body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      buffer.appendBuffer(new Uint8Array(value));
      await waitFor(buffer, 'updateend', signal);
    }
    source.endOfStream();
  } finally {
    reader.releaseLock();
  }
}
