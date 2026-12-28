import { describe, expect, it } from 'vitest';
import { FakeMailer } from './fake-mailer.js';

const email = { to: 'a@example.com', subject: 'Hi', text: 'Text' };

describe('fake mailer', () => {
  it('EML-04: fails as often as configured', async () => {
    await expect(new FakeMailer(1).send(email)).rejects.toThrow('Simulated mail failure');
    await expect(new FakeMailer(0.5, () => 0.4).send(email)).rejects.toThrow();
    await expect(new FakeMailer(0.5, () => 0.6).send(email)).resolves.toBeUndefined();
    await expect(new FakeMailer(0, () => 0).send(email)).resolves.toBeUndefined();
  });
});
