import {
  ConsoleSmsSender,
  ConsoleWhatsappSender,
  createSenders,
} from './sms.module';
import { KoonexiaSender } from './koonexia.sender';

const keys = {
  KOONEXIA_API_KEY: 'sk_live_abc123',
  KOONEXIA_SENDER: 'CornerGood',
  KOONEXIA_WHATSAPP_TEMPLATE: 'code_connexion',
  KOONEXIA_WHATSAPP_LANGUAGE: 'fr',
  KOONEXIA_WHATSAPP_FROM: '',
};

describe('createSenders', () => {
  it('writes in the logs with the console provider, WhatsApp included', () => {
    const senders = createSenders({ SMS_PROVIDER: 'console', ...keys });
    expect(senders.sms).toBeInstanceOf(ConsoleSmsSender);
    expect(senders.whatsapp).toBeInstanceOf(ConsoleWhatsappSender);
    expect(senders.whatsapp.whatsappEnabled).toBe(true);
  });

  it('sends both through one Koonexia sender (ADR-121)', () => {
    const senders = createSenders({ SMS_PROVIDER: 'koonexia', ...keys });
    expect(senders.sms).toBeInstanceOf(KoonexiaSender);
    expect(senders.whatsapp).toBe(senders.sms);
    expect(senders.whatsapp.whatsappEnabled).toBe(true);
  });

  it('offers no WhatsApp when no template is set', () => {
    const senders = createSenders({
      SMS_PROVIDER: 'koonexia',
      ...keys,
      KOONEXIA_WHATSAPP_TEMPLATE: '',
    });
    expect(senders.whatsapp.whatsappEnabled).toBe(false);
  });
});
