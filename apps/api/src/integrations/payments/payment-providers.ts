import { Inject, Injectable } from '@nestjs/common';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { OrangeMoneyProvider } from './orange-money.provider';
import type { PaymentProvider, ProviderKey } from './payment-provider';
import { WaveProvider } from './wave.provider';

/** Adaptateurs de paiement en ligne, configurés par les variables d'environnement (secrets jamais en base). */
@Injectable()
export class PaymentProviders {
  private readonly providers: Map<ProviderKey, PaymentProvider>;

  constructor(@Inject(ENV) env: Env) {
    this.providers = new Map<ProviderKey, PaymentProvider>([
      [
        'wave',
        new WaveProvider({
          apiKey: env.WAVE_API_KEY || undefined,
          webhookSecret: env.WAVE_WEBHOOK_SECRET || undefined,
          apiUrl: env.WAVE_API_URL,
        }),
      ],
      ['orange_money', new OrangeMoneyProvider()],
    ]);
  }

  get(key: string): PaymentProvider | null {
    return this.providers.get(key as ProviderKey) ?? null;
  }

  all(): PaymentProvider[] {
    return [...this.providers.values()];
  }

  /** Remplace un adaptateur (tests : opérateur simulé côté réseau, jamais en production). */
  use(provider: PaymentProvider): void {
    this.providers.set(provider.key, provider);
  }
}
