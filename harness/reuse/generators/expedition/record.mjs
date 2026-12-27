// Call with a dedicated scene. The host retains the canvas and its clock.
export async function record(canvas, scene, seconds = 2.4) {
  const stream = canvas.captureStream(30);
  try {
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks = [];
    recorder.ondataavailable = e => chunks.push(e.data);
    const done = new Promise((resolve, reject) => {
      recorder.onstop = resolve;
      recorder.onerror = e => reject(e.error);
    });
    scene.replay();
    recorder.start();
    const start = performance.now();
    let last = 0;
    do {
      const now = (await new Promise(requestAnimationFrame) - start)/1000;
      scene.update(now, now-last);
      last = now;
    } while (last < seconds);
    recorder.stop();
    await done;
    return new Blob(chunks, { type: recorder.mimeType });
  } finally { stream.getTracks().forEach(track => track.stop()); }
}
