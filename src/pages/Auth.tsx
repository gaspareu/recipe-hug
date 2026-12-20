import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Separator } from '@/components/ui/separator';

const emailSchema = z.string().email('Email invalide');
const passwordSchema = z.string().min(6, 'Le mot de passe doit contenir au moins 6 caractères');

export default function Auth() {
  const { user, loading, signIn, signUp, resetPassword } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sharedBy = searchParams.get('shared_by');
  const sharedRecipe = searchParams.get('recipe');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupDisplayName, setSignupDisplayName] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [showResetForm, setShowResetForm] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth`,
      },
    });
    if (error) {
      console.error('Google sign-in error:', error.message);
      setGoogleLoading(false);
    }
    // En cas de succès, le navigateur est redirigé vers Google : pas besoin de réinitialiser l'état.
  };

  // Redirect if already logged in
  useEffect(() => {
    if (user && !loading) {
      navigate('/home');
    }
  }, [user, loading, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      emailSchema.parse(loginEmail);
      passwordSchema.parse(loginPassword);
    } catch (err) {
      if (err instanceof z.ZodError) {
        setError(err.issues[0]?.message ?? 'Champs invalides');
        return;
      }
    }

    setIsSubmitting(true);
    const { error } = await signIn(loginEmail, loginPassword);
    setIsSubmitting(false);

    if (error) {
      let message = 'Erreur de connexion';
      const errorMsg = error.message.toLowerCase();

      if (errorMsg.includes('invalid login credentials') || errorMsg.includes('invalid_credentials')) {
        message = 'Email ou mot de passe incorrect';
      } else if (errorMsg.includes('email not confirmed')) {
        message = 'Veuillez confirmer votre email avant de vous connecter';
      } else if (errorMsg.includes('too many requests') || errorMsg.includes('rate limit')) {
        message = 'Trop de tentatives. Veuillez réessayer dans quelques minutes';
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
        message = 'Erreur de connexion réseau. Vérifiez votre connexion internet';
      } else if (errorMsg.includes('user not found')) {
        message = 'Aucun compte trouvé avec cet email';
      }

      setError(message);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      emailSchema.parse(resetEmail);
    } catch (err) {
      if (err instanceof z.ZodError) {
        setError(err.issues[0]?.message ?? 'Email invalide');
        return;
      }
    }

    setIsSubmitting(true);
    const { error } = await resetPassword(resetEmail);
    setIsSubmitting(false);

    if (error) {
      let message = 'Erreur lors de la réinitialisation';
      const errorMsg = error.message.toLowerCase();

      if (errorMsg.includes('rate limit') || errorMsg.includes('too many requests')) {
        message = 'Trop de demandes. Veuillez réessayer dans quelques minutes';
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
        message = 'Erreur de connexion réseau';
      }

      setError(message);
    } else {
      setShowResetForm(false);
      setResetEmail('');
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      emailSchema.parse(signupEmail);
      passwordSchema.parse(signupPassword);
    } catch (err) {
      if (err instanceof z.ZodError) {
        setError(err.issues[0]?.message ?? 'Champs invalides');
        return;
      }
    }

    setIsSubmitting(true);
    const { error } = await signUp(signupEmail, signupPassword, signupDisplayName || undefined);
    setIsSubmitting(false);

    if (error) {
      let message = "Erreur lors de l'inscription";
      const errorMsg = error.message.toLowerCase();

      if (errorMsg.includes('already registered') || errorMsg.includes('already exists')) {
        message = 'Un compte existe déjà avec cet email';
      } else if (errorMsg.includes('weak password') || errorMsg.includes('password')) {
        message = 'Le mot de passe est trop faible. Utilisez au moins 6 caractères';
      } else if (errorMsg.includes('invalid email')) {
        message = 'Adresse email invalide';
      } else if (errorMsg.includes('rate limit') || errorMsg.includes('too many requests')) {
        message = 'Trop de tentatives. Veuillez réessayer plus tard';
      } else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
        message = 'Erreur de connexion réseau';
      }

      setError(message);
    }
  };

  const errorAlert = error ? (
    <div
      role="alert"
      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {error}
    </div>
  ) : null;

  if (loading) {
    return (
      <div role="status" className="min-h-dvh flex items-center justify-center bg-background">
        <span className="sr-only">Vérification de la connexion…</span>
        <Loader2 aria-hidden="true" className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-background px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
      {sharedBy && sharedRecipe && (
        <div className="w-full max-w-md rounded-2xl bg-primary/10 px-4 py-3 text-center text-sm font-medium [overflow-wrap:anywhere]">
          {sharedBy} a partagé la recette « <strong>{sharedRecipe}</strong> » avec vous. Connectez-vous ou créez un compte pour la voir.
        </div>
      )}
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src="/brand/recipe-book-logo.png" alt="" className="mx-auto mb-2 size-16 object-contain" />
          <h1 className="font-solitreo text-3xl font-semibold leading-tight text-foreground">Mes Recettes</h1>
          <CardDescription>Connectez-vous pour gérer vos recettes</CardDescription>
        </CardHeader>

        <CardContent className="pb-4">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handleGoogleSignIn}
            loading={googleLoading}
          >
            {!googleLoading && (
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
            )}
            Continuer avec Google
          </Button>

          <div className="relative my-4">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
              ou
            </span>
          </div>
        </CardContent>
        
        <Tabs defaultValue="login" className="w-full" onValueChange={() => setError(null)}>
          <TabsList className="grid w-full grid-cols-2 mx-6" style={{ width: 'calc(100% - 3rem)' }}>
            <TabsTrigger value="login">Connexion</TabsTrigger>
            <TabsTrigger value="signup">Inscription</TabsTrigger>
          </TabsList>
          
          <TabsContent value="login">
            {showResetForm ? (
              <form onSubmit={handleResetPassword}>
                <CardContent className="space-y-4">
                  {errorAlert}
                  <div className="space-y-2">
                    <Label htmlFor="reset-email">Email</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="votre@email.com"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      required
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Un email vous sera envoyé avec un lien pour réinitialiser votre mot de passe.
                  </p>
                </CardContent>
                <CardFooter className="flex flex-col gap-2">
                  <Button type="submit" className="w-full" loading={isSubmitting}>
                    Envoyer le lien
                  </Button>
                  <Button 
                    type="button" 
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setError(null);
                      setShowResetForm(false);
                    }}
                  >
                    Retour à la connexion
                  </Button>
                </CardFooter>
              </form>
            ) : (
              <form onSubmit={handleLogin}>
                <CardContent className="space-y-4">
                  {errorAlert}
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="votre@email.com"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-x-2">
                      <Label htmlFor="login-password">Mot de passe</Label>
                      <Button 
                        type="button"
                        variant="link" 
                        className="px-0 min-h-11 text-sm text-muted-foreground"
                        onClick={() => {
                          setError(null);
                          setShowResetForm(true);
                        }}
                      >
                        Mot de passe oublié ?
                      </Button>
                    </div>
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                    />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button type="submit" className="w-full" loading={isSubmitting}>
                    Se connecter
                  </Button>
                </CardFooter>
              </form>
            )}
          </TabsContent>
          
          <TabsContent value="signup">
            <form onSubmit={handleSignup}>
              <CardContent className="space-y-4">
                {errorAlert}
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Nom d'affichage (optionnel)</Label>
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="Votre nom"
                    value={signupDisplayName}
                    onChange={(e) => setSignupDisplayName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    placeholder="votre@email.com"
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Mot de passe</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    placeholder="••••••••"
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    required
                  />
                </div>
              </CardContent>
              <CardFooter>
                <Button type="submit" className="w-full" loading={isSubmitting}>
                  Créer un compte
                </Button>
              </CardFooter>
            </form>
          </TabsContent>
        </Tabs>
      </Card>
    </main>
  );
}
