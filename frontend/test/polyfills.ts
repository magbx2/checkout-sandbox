import 'whatwg-fetch';
import { TextDecoder, TextEncoder } from 'node:util';
import { BroadcastChannel as NodeBroadcastChannel } from 'node:worker_threads';
import { ReadableStream as NodeReadableStream, TransformStream as NodeTransformStream, WritableStream as NodeWritableStream } from 'node:stream/web';

const target = globalThis as unknown as {
  TextEncoder?: typeof TextEncoder;
  TextDecoder?: typeof TextDecoder;
  BroadcastChannel?: unknown;
  ReadableStream?: unknown;
  TransformStream?: unknown;
  WritableStream?: unknown;
};

if (!target.TextEncoder) target.TextEncoder = TextEncoder;
if (!target.TextDecoder) target.TextDecoder = TextDecoder;
if (!target.BroadcastChannel) target.BroadcastChannel = NodeBroadcastChannel;
if (!target.ReadableStream) target.ReadableStream = NodeReadableStream;
if (!target.TransformStream) target.TransformStream = NodeTransformStream;
if (!target.WritableStream) target.WritableStream = NodeWritableStream;
