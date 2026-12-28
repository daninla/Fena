export interface Email {
  to: string;
  subject: string;
  text: string;
}

/** Throws when the email could not be handed over. */
export abstract class Mailer {
  abstract send(email: Email): Promise<void>;
}
