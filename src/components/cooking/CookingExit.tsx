import { X } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface Props {
  backup: { hasProgress: boolean; discard: () => void };
  onClose: () => void;
}

export function CookingExit({ backup, onClose }: Props) {
  const trigger = (
    <Button variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="Quitter le mode cuisine"
      onClick={backup.hasProgress ? undefined : onClose}>
      <X aria-hidden="true" />
    </Button>
  );
  if (!backup.hasProgress) return trigger;
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Quitter la cuisine ?</AlertDialogTitle>
          <AlertDialogDescription>
            Vous perdrez votre progression et les minuteurs en cours seront arrêtés.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={buttonVariants()}>Continuer à cuisiner</AlertDialogCancel>
          <AlertDialogAction className={buttonVariants({ variant: 'outline' })} onClick={() => { backup.discard(); onClose(); }}>Quitter</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
