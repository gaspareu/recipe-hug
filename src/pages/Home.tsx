import { ModeNavigation } from '@/components/layout/ModeNavigation';
import { Link } from 'react-router-dom';
import { Plus, User } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { useHomeChat } from '@/hooks/useHomeChat';
import { useSwipeNavigation } from '@/hooks/useSwipeNavigation';
import { useViewportHeight } from '@/hooks/useViewportHeight';
import { ChatInterface } from '@/components/chat/ChatInterface';
import { RecipeReview } from '@/components/chat/RecipeReview';
import { CookingModeContainer } from '@/components/cooking/CookingModeContainer';
import { InstallBanner } from '@/components/InstallBanner';

export default function Home() {
  const {
    messages, isStreaming, toolActivity, isSavingRecipe,
    sendMessage, resetChat, createProposedRecipe, regenerateResponse, stopGeneration,
    cookingRecipeId, cookingServings, startCooking, stopCooking,
  } = useHomeChat();
  const prefersReducedMotion = useReducedMotion();

  const { handlers: swipeHandlers, style: swipeStyle } = useSwipeNavigation({
    targetRoute: '/dashboard', direction: 'left', threshold: 80,
  });
  useViewportHeight();

  const defaultSuggestions = ['Planifier ma semaine', 'Chercher une recette de poulet', 'Créer une recette de tarte', 'Voir toutes mes recettes'];

  const hasConversation = messages.length > 1;

  // La coquille est collée au viewport visuel : `fixed` + `top: --app-vh-top`.
  // En flux normal, iOS fait défiler la page à l'ouverture du clavier pour
  // dégager le champ focalisé, et l'écran reste décalé une fois le clavier
  // refermé (cf. useViewportHeight).
  return (
    <div
      className="fixed inset-x-0 top-[var(--app-vh-top,0px)] h-[var(--app-vh,100dvh)] flex flex-col bg-background pt-[env(safe-area-inset-top)]"
      {...swipeHandlers}
      style={swipeStyle}
    >
      {/* Minimal header */}
      <header className="shrink-0 z-10 px-4 py-2.5 bg-background/80 backdrop-blur-xs">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={resetChat} disabled={isStreaming || !hasConversation} aria-label="Nouvelle conversation" className="h-11 w-11">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <Button asChild variant="ghost" size="icon" className="h-11 w-11 rounded-full">
            <Link to="/profile" aria-label="Profil"><User className="h-5 w-5" /></Link>
          </Button>
        </div>
      </header>

      {/* Chat area */}
      <main className="flex-1 flex flex-col max-w-3xl mx-auto w-full min-h-0">
        {!cookingRecipeId && <RecipeReview key={messages[0]?.timestamp.getTime()} />}
        <ChatInterface
          messages={messages}
          isStreaming={isStreaming}
          toolActivity={toolActivity}
          isSavingRecipe={isSavingRecipe}
          sendMessage={sendMessage}
          onCreateRecipe={createProposedRecipe}
          onStartCooking={startCooking}
          regenerateResponse={regenerateResponse}
          stopGeneration={stopGeneration}
          suggestions={defaultSuggestions}
          placeholder="Poser une question"
          showWelcomeScreen={true}
          skipFirstMessage={true}
          welcomeContent={
            <div className="flex flex-auto shrink-0 flex-col items-center justify-center px-4 py-3">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.5, ease: 'easeOut' }}
                className="flex flex-col items-center"
              >
                <img src="/brand/recipe-book-logo.png" alt="" className="mb-[18px] h-[72px] w-[72px] object-contain opacity-95 [@media(max-height:700px)]:hidden" />
                <h1 className="text-3xl [@media(max-height:700px)]:text-xl md:text-4xl font-solitreo text-foreground text-center mb-2">
                  Toujours prêt à cuisiner.
                </h1>
                <p className="text-muted-foreground text-center text-sm md:text-base [@media(max-height:610px)]:hidden">
                  Chef, votre assistant culinaire personnel
                </p>
              </motion.div>
            </div>
          }
        />
      </main>
      {/* Bannière d'installation PWA dans le flux (pas fixed) pour ne pas masquer l'input */}
      <div className="shrink-0 pb-[var(--app-safe-area-bottom,env(safe-area-inset-bottom))]">
        <AnimatePresence initial={false}>
          {!hasConversation && !cookingRecipeId && (
            <motion.div
              key="modes"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            >
              <ModeNavigation inline />
            </motion.div>
          )}
        </AnimatePresence>
        <InstallBanner />
      </div>

      {/* Mode cuisine plein écran (déclenché par l'assistant ou le bouton « Cuisiner ») */}
      {cookingRecipeId && (
        <CookingModeContainer
          recipeId={cookingRecipeId}
          initialServings={cookingServings}
          onStartCooking={startCooking}
          onClose={stopCooking}
        />
      )}
    </div>
  );
}
