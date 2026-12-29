import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeStoredRecord,decodeStoredRecord} from '../project/store.mjs';

const bytes=new Uint8Array([82,73,70,70,0,127,128,255]);
const wav=()=>new Blob([bytes],{type:'audio/wav'});

test('persisted audio uses binary buffers and reads as identical WAV blobs',async()=>{
 const original={id:'project',current:{revision:2},history:[{revision:1}],blobs:{currentAudio:wav(),historyAudio:wav()}};
 const encoded=await encodeStoredRecord(original);
 assert.ok(encoded.blobs.currentAudio instanceof ArrayBuffer);
 assert.ok(encoded.blobs.historyAudio instanceof ArrayBuffer);
 assert.ok(original.blobs.currentAudio instanceof Blob);
 const recovered=decodeStoredRecord(structuredClone(encoded));
 assert.deepEqual(recovered.history,original.history);
 assert.deepEqual(recovered.current,original.current);
 for(const blob of Object.values(recovered.blobs)){
  assert.ok(blob instanceof Blob);assert.equal(blob.type,'audio/wav');
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes);
 }
});

test('legacy Blob records and mixed binary records remain readable',async()=>{
 const legacy=wav();
 const record=decodeStoredRecord({blobs:{legacy,binary:await wav().arrayBuffer()}});
 assert.equal(record.blobs.legacy,legacy);
 assert.deepEqual(new Uint8Array(await record.blobs.binary.arrayBuffer()),bytes);
 const upgraded=await encodeStoredRecord(record);
 assert.ok(Object.values(upgraded.blobs).every(value=>value instanceof ArrayBuffer));
});

test('empty and malformed stored audio handled without silent coercion',async()=>{
 assert.equal(decodeStoredRecord(undefined),undefined);
 assert.deepEqual(await encodeStoredRecord({blobs:{}}),{blobs:{}});
 assert.throws(()=>decodeStoredRecord({blobs:{bad:'invalid'}}),/Formato de almacenamiento/);
});
