import { Injectable } from '@nestjs/common';
import { Subject, filter, map, type Observable } from 'rxjs';

/**
 * Signal « nouvelles notifications » vers les cloches ouvertes (SSE). En mémoire de l'instance : avec plusieurs
 * instances de l'API, le flux renvoie aussi le compteur à intervalle régulier, ce qui rattrape les signaux émis
 * ailleurs. Le signal part après un court délai pour laisser la transaction de l'appelant se valider.
 */
@Injectable()
export class NotificationStream {
  private readonly signals = new Subject<{ institutionId: string; userId: string }>();

  ping(institutionId: string, userIds: string[]): void {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return;
    setTimeout(() => {
      for (const userId of unique) this.signals.next({ institutionId, userId });
    }, 300).unref();
  }

  for(institutionId: string, userId: string): Observable<void> {
    return this.signals.pipe(
      filter((s) => s.institutionId === institutionId && s.userId === userId),
      map(() => undefined),
    );
  }
}
