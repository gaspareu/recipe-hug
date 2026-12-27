import { expect, it, vi } from 'vitest';
import { streamMp3 } from './streamMp3';

it('lit les fragments dans l’ordre sans attendre la fin du téléchargement', async () => {
  const buffer = Object.assign(new EventTarget(), { appendBuffer: vi.fn() });
  const source = {
    readyState: 'open',
    addSourceBuffer: () => buffer,
    endOfStream: vi.fn(),
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(Uint8Array.of(1));
      controller.enqueue(Uint8Array.of(2));
      controller.close();
    },
  });
  const done = streamMp3(source as unknown as MediaSource, body, new AbortController().signal);
  await vi.waitFor(() => expect(buffer.appendBuffer).toHaveBeenCalledTimes(1));
  expect(source.endOfStream).not.toHaveBeenCalled();
  buffer.dispatchEvent(new Event('updateend'));
  await vi.waitFor(() => expect(buffer.appendBuffer).toHaveBeenCalledTimes(2));
  buffer.dispatchEvent(new Event('updateend'));
  await done;
  expect(buffer.appendBuffer.mock.calls).toEqual([[Uint8Array.of(1)], [Uint8Array.of(2)]]);
  expect(source.endOfStream).toHaveBeenCalledOnce();
});
