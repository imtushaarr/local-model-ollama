import { statfs } from 'node:fs/promises';
import { homedir, totalmem } from 'node:os';
import { Injectable } from '@nestjs/common';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/**
 * What this computer has room for. Only meaningful for an Ollama running on it;
 * Ollama keeps models under the home directory unless told otherwise.
 */
@Injectable()
export class Machine {
  async capacity(ollamaUrl: string) {
    if (!LOOPBACK.has(new URL(ollamaUrl).hostname)) return null;
    const disk = await statfs(homedir());
    return { freeDiskBytes: disk.bavail * disk.bsize, memoryBytes: totalmem() };
  }
}
