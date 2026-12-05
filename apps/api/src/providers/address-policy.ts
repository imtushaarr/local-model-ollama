import { lookup } from 'node:dns';
import { lookup as resolveName } from 'node:dns/promises';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent, fetch as agentFetch } from 'undici';
import { ProviderUnavailableError } from './provider.errors.js';

/*
 * Anyone with an account chooses where their Ollama is, and this server then
 * calls it. Only public addresses are called, unless the operator lists others
 * in PROVIDER_ALLOWED_HOSTS.
 */

export class AddressNotAllowedError extends ProviderUnavailableError {
  constructor() {
    super(
      'This address is not allowed. Exorai only connects to public addresses, or to ones the server operator lists in PROVIDER_ALLOWED_HOSTS.',
    );
  }
}

/** Allowed outside production when nothing is set: an Ollama on this computer. */
const LOCAL_OLLAMA = '127.0.0.1:11434,localhost:11434,[::1]:11434';

const reserved = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  reserved.addSubnet(network, prefix, 'ipv4');
}
// Special blocks inside the public IPv6 range.
for (const [network, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  reserved.addSubnet(network, prefix, 'ipv6');
}
// Everything outside it is loopback, link-local, private, multicast or similar.
const publicIpv6 = new BlockList();
publicIpv6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !reserved.check(address, 'ipv4');
  if (family === 6) {
    return (
      publicIpv6.check(address, 'ipv6') && !reserved.check(address, 'ipv6')
    );
  }
  return false;
}

/** Whether the operator trusts this host, or this host and port. */
export function isListed(url: URL, env: NodeJS.ProcessEnv = process.env) {
  const list =
    env.PROVIDER_ALLOWED_HOSTS ??
    (env.NODE_ENV === 'production' ? '' : LOCAL_OLLAMA);
  const port = url.port || (url.protocol === 'https:' ? '443' : '80');
  return list
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some(
      (entry) => entry === url.hostname || entry === `${url.hostname}:${port}`,
    );
}

const literal = (url: URL) => url.hostname.replace(/^\[|\]$/g, '');

/**
 * For an address being saved. A name that does not resolve yet passes: every
 * connection is checked again.
 */
export async function assertAllowedAddress(address: string) {
  const url = new URL(address);
  if (isListed(url)) return;
  const host = literal(url);
  const found = isIP(host)
    ? [host]
    : await resolveName(host, { all: true }).then(
        (answers) => answers.map((answer) => answer.address),
        () => [],
      );
  if (!found.every(isPublicAddress)) throw new AddressNotAllowedError();
}

// Checks the very addresses being connected to, so that a name cannot answer
// one thing when checked and another when used.
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, answers) => {
    if (error) return callback(error, '');
    if (!answers.every((answer) => isPublicAddress(answer.address))) {
      return callback(new AddressNotAllowedError(), '');
    }
    if (options.all) return callback(null, answers);
    callback(null, answers[0].address, answers[0].family);
  });
};

const publicOnly = new Agent({ connect: { lookup: publicLookup } });

/** `fetch`, for an address a user chose. */
export async function providerFetch(
  address: string,
  init: RequestInit,
): Promise<Response> {
  const url = new URL(address);
  if (isListed(url)) return fetch(url, init);
  const host = literal(url);
  // A literal address is never looked up, so it is checked here.
  if (isIP(host) && !isPublicAddress(host)) throw new AddressNotAllowedError();
  try {
    return (await agentFetch(url, {
      ...(init as Parameters<typeof agentFetch>[1]),
      dispatcher: publicOnly,
    })) as unknown as Response;
  } catch (error) {
    const cause = (error as { cause?: unknown }).cause;
    throw cause instanceof AddressNotAllowedError ? cause : error;
  }
}
