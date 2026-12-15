import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser } from 'playwright-core';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';

/** A4 : documents ; A4L : A4 paysage (diplôme) ; A6 (105 × 148 mm) : carte d'étudiant, recto puis verso (D-99). */
export type PageFormat = 'A4' | 'A4L' | 'A6';

/**
 * HTML → PDF par Chromium côté serveur (CLAUDE.md §3). Un navigateur partagé, lancé à la première demande ;
 * chaque document a sa propre page, sans accès réseau (le HTML embarque ses images).
 */
@Injectable()
export class PdfRenderer implements OnModuleDestroy {
  private readonly logger = new Logger(PdfRenderer.name);
  private browser?: Promise<Browser>;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async render(html: string, format: PageFormat = 'A4'): Promise<Buffer> {
    const browser = await this.launch();
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true });
    try {
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdf = await page.pdf(
        format === 'A6'
          ? {
              width: '105mm',
              height: '148mm',
              printBackground: true,
              margin: { top: '0', bottom: '0', left: '0', right: '0' },
            }
          : {
              format: 'A4',
              landscape: format === 'A4L',
              printBackground: true,
              margin: { top: '0', bottom: '0', left: '0', right: '0' },
            },
      );
      return Buffer.from(pdf);
    } finally {
      await context.close();
    }
  }

  private launch(): Promise<Browser> {
    this.browser ??= chromium
      .launch({ executablePath: this.env.PDF_CHROMIUM_PATH || undefined, headless: true })
      .then((browser) => {
        browser.on('disconnected', () => {
          this.browser = undefined;
        });
        return browser;
      })
      .catch((error: unknown) => {
        this.browser = undefined;
        this.logger.error(`Chromium indisponible : ${(error as Error).message}`);
        throw error;
      });
    return this.browser;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.browser) await (await this.browser.catch(() => null))?.close();
  }
}
