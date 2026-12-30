import {PassThrough} from 'node:stream';
import {EventEmitter} from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import {startTunnel} from './tunnel.mjs';

class MockChild extends EventEmitter {
  constructor({closeOnKill = true} = {}) {
    super();
    this.stdout = new PassThrough();
    this.stderr = new EventEmitter();
    this.kills = [];
    this.closeOnKill = closeOnKill;
  }

  kill(signal) {
    this.kills.push(signal);
    if (this.closeOnKill) queueMicrotask(() => this.emit('close', 0, signal));
    return true;
  }
}

const registration=address=>JSON.stringify({type:'run.localhost.tunnel.registered',data:{address}})+'\r\n';
function launcher(child, calls = []) {
  return (bin, args, options) => {
    calls.push({bin, args, options});
    return child;
  };
}

test('starts a loopback-only SSH tunnel without using user config or credentials', async () => {
  const child = new MockChild();
  const calls = [];
  let exits = 0;
  const pending = startTunnel({
    port: 4179,
    bin: '/usr/bin/ssh',
    spawnProcess: launcher(child, calls),
    onExit: () => { exits += 1; },
    timeoutMs: 100,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].bin, '/usr/bin/ssh');
  const args = calls[0].args;
  for(const arg of ['80:127.0.0.1:4179','StrictHostKeyChecking=yes','IdentityAgent=none','IdentityFile=none','nokey@localhost.run','UserKnownHostsFile=relay.known_hosts']){
    assert.ok(args.includes(arg));
  }
  assert.deepEqual(args.slice(0,2),['-F','/dev/null']);
  assert.equal(calls[0].options.shell,false);
  const message=registration('paper-abc.app.lhr.life');
  child.stdout.write(message.slice(0,12));
  child.stdout.write(message.slice(12));
  const tunnel = await pending;
  assert.equal(tunnel.origin, 'https://paper-abc.app.lhr.life');
  assert.equal(exits, 0);
  await tunnel.close();
  assert.deepEqual(child.kills, ['SIGTERM']);
  assert.equal(exits, 0);
});

test('requires an absolute binary, a valid port, and HTTPS registration output', async () => {
  await assert.rejects(
    startTunnel({port: 4179, bin: 'ssh', spawnProcess: () => new MockChild()}),
    (error) => error.code === 'TUNNEL_INVALID_BINARY',
  );
  await assert.rejects(
    startTunnel({port: 0, bin: '/usr/bin/ssh', spawnProcess: () => new MockChild()}),
    (error) => error.code === 'TUNNEL_INVALID_PORT',
  );

  const child = new MockChild();
  const pending = startTunnel({
    port: 4179,
    bin: '/usr/bin/ssh',
    spawnProcess: launcher(child),
    timeoutMs: 30,
  });
  child.stdout.emit('data', 'Registered tunnel connection\nhttp://paper.app.lhr.life\n');
  await assert.rejects(pending, (error) => error.code === 'TUNNEL_START_TIMEOUT');
  assert.deepEqual(child.kills, ['SIGTERM']);
});

test('aborts startup and reports an unexpected post-start exit exactly once', async () => {
  const controller = new AbortController();
  const child = new MockChild();
  const pending = startTunnel({
    port: 4179,
    bin: '/usr/bin/ssh',
    spawnProcess: launcher(child),
    signal: controller.signal,
    timeoutMs: 100,
  });
  controller.abort();
  await assert.rejects(pending, (error) => error.code === 'TUNNEL_ABORTED');
  assert.deepEqual(child.kills, ['SIGTERM']);

  let exits = 0;
  const runningChild = new MockChild();
  const running = startTunnel({
    port: 4179,
    bin: '/usr/bin/ssh',
    spawnProcess: launcher(runningChild),
    onExit: () => { exits += 1; },
    timeoutMs: 100,
  });
  runningChild.stdout.write(registration('paper-def.app.lhr.life'));
  await running;
  runningChild.stdout.write(registration('another.app.lhr.life'));
  runningChild.emit('close', 1, null);
  runningChild.emit('error', new Error('late child error'));
  assert.equal(exits, 1);
});
