'use client';

import { Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EntityForm } from '@/components/institution/campuses';
import { useMe } from '@/components/providers/me-provider';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { fieldError } from '@/lib/api-client';

/** Correction de son propre nom, depuis « Mon compte ». */
export function EditProfileButton() {
  const me = useMe();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        icon={<Pencil className="size-3.5" />}
        onClick={() => setOpen(true)}
      >
        Modifier
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Modifier mon nom">
        {open && (
          <EntityForm
            initial={{ firstName: me.user.firstName, lastName: me.user.lastName }}
            path="/auth/profile"
            method="PATCH"
            onCancel={() => setOpen(false)}
            onSaved={() => {
              setOpen(false);
              router.refresh();
            }}
            render={(form, set, error) => (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Prénom *"
                  value={form.firstName}
                  onChange={(e) => set('firstName', e.target.value)}
                  error={fieldError(error, 'firstName')}
                />
                <Field
                  label="Nom *"
                  value={form.lastName}
                  onChange={(e) => set('lastName', e.target.value)}
                  error={fieldError(error, 'lastName')}
                />
              </div>
            )}
          />
        )}
      </Dialog>
    </>
  );
}
