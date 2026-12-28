const {test,expect}=require('@playwright/test');
test('mixer session controls and rendered meters',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8080');
 await page.locator('#dawTab').click();
 await expect(page.locator('#mixerPanel')).toBeVisible();
 await expect(page.locator('#mixerMaster .mixer-strip')).toHaveCount(1);
 await page.locator('#addMidiTrack').click();
 const midi=page.locator('#mixerChannels .mixer-midi');
 await expect(midi).toHaveCount(1);
 await page.locator('#midiApply').click();
 await expect(midi.locator('.mixer-peak')).not.toHaveText('Sin medir');
 await expect(midi.locator('.mixer-peak')).not.toHaveText('-120.0 dB');
 await midi.locator('.mute').click();
 await expect(midi.locator('.mute')).toHaveAttribute('aria-pressed','true');
 await expect(midi.locator('.mixer-peak')).toHaveText('-120.0 dB');
 await page.locator('#undoEdit').click();
 await expect(midi.locator('.mute')).toHaveAttribute('aria-pressed','false');
 await page.locator('#redoEdit').click();
 await expect(midi.locator('.mute')).toHaveAttribute('aria-pressed','true');
 await midi.locator('.mute').click();
 await page.locator('#drumNew').click();
 await expect(page.locator('#mixerChannels .mixer-drum')).toHaveCount(1);
 await midi.locator('.solo').click();
 await expect(page.locator('#mixerChannels .mixer-drum')).toHaveClass(/inaudible/);
 await midi.locator('.mixer-pan').fill('-0.5');
 await expect(midi.locator('.mixer-pan')).toHaveValue('-0.5');
 await midi.locator('.mixer-fader').fill('-6');
 await expect(midi.locator('.mixer-fader')).toHaveValue('-6');
 await page.locator('#mixerMaster .mixer-fader').fill('-3');
 await expect(page.locator('#mixerMaster .mixer-fader')).toHaveValue('-3');
 page.once('dialog',d=>d.accept());
 await page.locator('#mixerReset').click();
 await expect(midi.locator('.mixer-fader')).toHaveValue('0');
 await expect(midi.locator('.solo')).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('#mixerMaster .mixer-fader')).toHaveValue('0');
 expect(errors).toEqual([]);
});

test('saved mixer survives reload with identical stereo WAV',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await page.locator('#dawTab').click();
 await page.locator('#addMidiTrack').click();
 await page.locator('#midiApply').click();
 const midi=page.locator('#mixerChannels .mixer-midi');
 await expect(midi.locator('.mixer-peak')).not.toHaveText('-120.0 dB');
 await midi.locator('.mixer-fader').fill('-6');
 await midi.locator('.mixer-pan').fill('-1');
 await midi.locator('.solo').click();
 await page.locator('#mixerMaster .mixer-fader').fill('-3');
 await expect(page.locator('#mixerReset')).toBeEnabled();
 const readWav=()=>page.locator('#save').evaluate(async a=>{
   const bytes=await (await fetch(a.href)).arrayBuffer();
   const v=new DataView(bytes);
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
   let left=0,right=0;
   for(let i=44;i+3<bytes.byteLength;i+=4){left=Math.max(left,Math.abs(v.getInt16(i,true)));right=Math.max(right,Math.abs(v.getInt16(i+2,true)));}
   return {riff:v.getUint32(0),channels:v.getUint16(22,true),rate:v.getUint32(24,true),bits:v.getUint16(34,true),left,right,hash};
 });
 const before=await readWav();
 expect(before.riff).toBe(0x52494646);
 expect(before.channels).toBe(2);
 expect(before.rate).toBe(32000);
 expect(before.bits).toBe(16);
 expect(before.left).toBeGreaterThan(0);
 expect(before.right).toBe(0);
 await page.locator('#projectTitle').fill('Mixer roundtrip');
 await page.locator('#saveProject').click();
 await expect(page.locator('#projectStatus')).toContainText('Guardado');
 await page.reload();
 await expect(page.locator('#savedProjects option').filter({hasText:'Mixer roundtrip'})).toHaveCount(1);
 const id=await page.locator('#savedProjects option').filter({hasText:'Mixer roundtrip'}).getAttribute('value');
 await page.locator('#savedProjects').selectOption(id);
 await page.locator('#openProject').click();
 await expect(midi.locator('.mixer-fader')).toHaveValue('-6');
 await expect(midi.locator('.mixer-pan')).toHaveValue('-1');
 await expect(midi.locator('.solo')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#mixerMaster .mixer-fader')).toHaveValue('-3');
 await expect(page.locator('#projectStatus')).toContainText('Proyecto abierto');
 expect(await readWav()).toEqual(before);
});

test('multitrack ZIP download and invalidation',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await page.locator('#dawTab').click();
 const button=page.locator('#exportTracks'),link=page.locator('#trackZipDownload'),mode=page.locator('#trackExportMode');
 await expect(button).toBeDisabled();
 await page.locator('#addMidiTrack').click();
 await page.locator('#midiApply').click();
 await expect(button).toBeEnabled();
 const inspect=()=>link.evaluate(async a=>{
  const bytes=await(await fetch(a.href)).arrayBuffer(),v=new DataView(bytes);
  let offset=0,names=[],manifest;
  while(offset+30<=v.byteLength&&v.getUint32(offset,true)===0x04034b50){
   const size=v.getUint32(offset+18,true),n=v.getUint16(offset+26,true),extra=v.getUint16(offset+28,true);
   const name=new TextDecoder().decode(new Uint8Array(bytes,offset+30,n));
   const start=offset+30+n+extra;names.push(name);
   if(name==='manifest.json')manifest=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,start,size)));
   offset=start+size;
  }
  return {names,manifest};
 });
 for(const value of ['mixed','dry']){
  await mode.selectOption(value);
  await expect(link).toBeHidden();
  await button.click();
  await expect(link).toBeVisible();
  const result=await inspect();
  expect(result.manifest.mode).toBe(value);
  expect(result.names).toContain('manifest.json');
  expect(result.names.some(n=>n.endsWith('.wav'))).toBe(true);
  const pending=page.waitForEvent('download');
  await link.click();
  const download=await pending;
  expect(download.suggestedFilename()).toBe('br-sonic-tracks.zip');
  expect(await download.failure()).toBeNull();
 }
 await page.locator('#mixerChannels .mixer-midi .mute').click();
 await expect(link).toBeHidden();
 await button.click();
 await expect(link).toBeVisible();
 page.once('dialog',d=>d.accept());
 await page.locator('#newProject').click();
 await expect(link).toBeHidden();
 await expect(button).toBeDisabled();
});

test('studio navigation preserves session and transport',async({page})=>{
 await page.goto('http://127.0.0.1:8080');
 await page.locator('#dawTab').click();
 const nav=page.locator('#studioNav');
 await nav.locator('[data-view=midi]').click();
 await expect(page.locator('#midiPanel')).toBeVisible();
 await expect(page.locator('#timelinePanel')).toBeHidden();
 await page.locator('#addMidiTrack').click();
 await page.locator('#midiApply').click();
 await nav.locator('[data-view=mixer]').click();
 await expect(page.locator('#mixerChannels .mixer-midi')).toHaveCount(1);
 await expect(page.locator('.transport')).toBeVisible();
 await expect(page.locator('#midiPanel')).toBeHidden();
 await nav.locator('[data-view=all]').click();
 await expect(page.locator('#midiPanel')).toBeVisible();
 await expect(page.locator('#timelinePanel')).toBeVisible();
 await expect(nav.locator('[data-view=all]')).toHaveAttribute('aria-pressed','true');
});
