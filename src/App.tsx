import { HashRouter, NavLink, Navigate, Route, Routes } from "react-router-dom";
import { useCards } from "./lib/cards";
import { IS_STAGING } from "./lib/channel";
import { CollectionPage } from "./pages/CollectionPage";
import { DecksPage } from "./pages/DecksPage";
import { DeckDetailPage } from "./pages/DeckDetailPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SuggestionsPage } from "./pages/SuggestionsPage";
import { ValuePage } from "./pages/ValuePage";
import { TournamentsPage } from "./pages/TournamentsPage";
import { LeaderPage } from "./pages/LeaderPage";
import { CardViewerProvider } from "./components/CardViewer";

// HashRouter (URLs en #/decks) : fonctionne tel quel sur GitHub Pages et hors ligne, sans réécriture côté serveur.
export default function App() {
  const { index, error } = useCards();

  return (
    <HashRouter>
      {IS_STAGING && (
        <div className="staging-banner">
          Version de test · données séparées de ta vraie collection ·{" "}
          <a href="../">ouvrir l'app normale</a>
        </div>
      )}
      <nav className="topnav">
        <span className="brand">OPTCG Collection</span>
        <NavLink to="/collection">Collection</NavLink>
        <NavLink to="/decks">Decks</NavLink>
        <NavLink to="/suggestions">Suggestions</NavLink>
        <NavLink to="/valeur">Valeur</NavLink>
        <NavLink to="/tournois">Tournois</NavLink>
        <NavLink to="/reglages" aria-label="Réglages" title="Réglages">
          <span className="hide-sm">Réglages</span>
          <span className="show-sm" aria-hidden="true">
            ⚙︎
          </span>
        </NavLink>
      </nav>
      <main>
        {error && (
          <p className="empty warn">
            Impossible de charger la base de cartes : {error}
          </p>
        )}
        {!index && !error && <p className="muted">Chargement des cartes…</p>}
        {index && (
          <CardViewerProvider>
            <Routes>
              <Route
                path="/collection"
                element={<CollectionPage index={index} />}
              />
              <Route path="/decks" element={<DecksPage index={index} />} />
              <Route
                path="/decks/:id"
                element={<DeckDetailPage index={index} />}
              />
              <Route
                path="/suggestions"
                element={<SuggestionsPage index={index} />}
              />
              <Route path="/valeur" element={<ValuePage index={index} />} />
              <Route
                path="/tournois"
                element={<TournamentsPage index={index} />}
              />
              <Route
                path="/leader/:code"
                element={<LeaderPage index={index} />}
              />
              <Route
                path="/reglages"
                element={<SettingsPage index={index} />}
              />
              <Route path="*" element={<Navigate to="/decks" replace />} />
            </Routes>
          </CardViewerProvider>
        )}
      </main>
    </HashRouter>
  );
}
