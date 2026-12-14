# RL Companion iOS — Spécifications UI/UX natives (SwiftUI)

Projet: rl-companion (Rocket League Item Shop) — Application native iOS
Cible: iOS 17+, iPhone (portrait), iPadOS optionnel (semi-adaptatif)
Dernière mise à jour: 2026-09-14
Surfaces: Explore (boutique) + Inspect (détail d'item) + Organize (wishlist) + Settings (réglages)

---

## 0. Surface & principes

- PRIMARY = Explore (Browse) : galerie de cartes, filtres, lecture de rotation.
- SECONDARY = Inspect : un seul item, focus, action.
- Posture = iOS natif pur, 100% composants SwiftUI + UIKit natifs (SF Symbols,
  NavigationStack, .searchable, TabView, sheets, haptics). Pas de WebView,
  pas de composants custom lourds.
- Dark mode exclusif (design system Apple Craft + Rocket League Soul).
- Haptic léger sur: favori, filtre, ajout wishlist, fin de rotation, erreur.
- Tap targets >= 44pt, accessibilité (Dynamic Type L/M, Bold Text, Reduce Motion
  respectés, UIAccessibility par valeur).

---

## 1. Valeurs de marque

- Rocket League Soul: rythme rapide, boost, friandises quotidiennes, badge crédits.
- Apple Craft: matériaux translucides, SF Pro, masques, gestures, haptics.
- Tone: direct, game-first. Aucune métrique morte. Chaque pixel aide à décider
  (acheter, souhaiter, attendre la rotation).

---

## 2. Tokens

### 2.1 Couleurs
| Token | Hex (dark) | Usage |
|---|---|---|
| bg.oled | #141416 | Fond de l'app (OLED) |
| bg.elev1 | #1C1C1E | Surfaces pleines (cartes, tiles) |
| bg.elev2 | #242426 | Surfaces élevées, inputs |
| label.base | #F5F5F7 | Texte principal |
| label.secondary | #98989D | Texte secondaire, métadonnées |
| label.tertiary | #636366 | Placeholders, désactivé |
| separator | #38383A | Séparateurs, bordures faibles |
| accent.blue | #4DA3FF | Actions primaires, sélection (Shop/Blue) |
| accent.orange | #FF9F2E | Crédits, prix, actions secondaires (Orange) |
| semantic.success | #30D158 | Disponible, statut OK |
| semantic.warning | #FFD60A | Expiration proche |
| semantic.danger | #FF453A | Erreur, suppression |
| white | #FFFFFF | Texte sur accent, haptics |

Variantes alpha (sur OLED):
- accent.blue.soft = #4DA3FF @ 12% (fonds de chips)
- accent.orange.soft = #FF9F2E @ 12% (fond badge prix)
- surface.glass = ultraThinMaterial (@ 60-70% luminance du fond)

### 2.2 Raretés (bordures officielles RL)
| Rareté | Hex bordure | Glow (shadow) | Position |
|---|---|---|---|
| Black Market | #FF2D94 | 0 0 8 rgba(255,45,148,0.45) | Bordure 1.5pt |
| Exotic | #FFB84D | 0 0 8 rgba(255,184,77,0.40) | Bordure 1.5pt |
| Import | #EB4B4B | 0 0 6 rgba(235,75,75,0.35) | Bordure 1.5pt |
| Very Rare | #8847FF | 0 0 6 rgba(136,71,255,0.35) | Bordure 1.5pt |
| Rare | #4B69FF | 0 0 4 rgba(75,105,255,0.30) | Bordure 1.5pt |
| Limited | #15E6B5 | 0 0 4 rgba(21,230,181,0.30) | Texte seul (pas de bordure) |

Règle: la bordure rareté est un trait de 1.5pt autour de la carte (pas un
remplissage), avec glow diffus. Le badge de rareté (texte + pastille) reste
toujours lisible, même quand la bordure est éteinte (surface neutre).

### 2.3 Typographie SF Pro
| Style | Taille | Poids | Usage |
|---|---|---|---|
| Large Title | 34 | Bold | Titre de navigation (large) |
| Title 2 | 22 | Semibold | Titres de section |
| Headline | 17 | Semibold | Nom d'item (carte) |
| Subheadline | 15 | Regular | Type d'item, métadonnées |
| Body | 17 | Regular | Descriptions |
| Callout | 16 | Medium | Prix (badge) |
| Footnote | 13 | Regular | Compteurs, timers, étiquettes |
| Caption 2 | 11 | Medium | Mono-étiquettes (timer) |
| Numeric | 20 | Semibold | Prix principal (détail), tabular-nums |

SF Mono réservé aux timers (compteur à rebours) pour stabilité visuelle.

### 2.4 Espacement, rayons, surfaces
| Token | Valeur | Usage |
|---|---|---|
| space.2 | 8 | gap serré entre métadonnées |
| space.3 | 12 | padding interne cartes |
| space.4 | 16 | padding écran, gap standard |
| space.5 | 20 | gap entre sections |
| radius.sm | 10 | chips, pastilles |
| radius.md | 14 | inputs, tiles internes |
| radius.lg | 18 | cartes |
| radius.xl | 28 | sheets, large tiles, widget |
| elevation.1 | shadow 0 1 0 rgba(0,0,0,0.4) | inset top-light |
| elevation.2 | shadow 0 18 32 rgba(0,0,0,0.38) + 0 4 8 rgba(0,0,0,0.5) | sheets, FAB |
| material.glass | ultraThinMaterial | tab bar, nav bar, sheets, barres |
| material.card | .background .ultraThinMaterial overlay + .background .background.opacity(0.72) | cartes translucides |

### 2.5 Motion & Haptics
| Événement | Durée | Animation | Haptic |
|---|---|---|---|
| Push détail | push standard | NavigationStack push | — |
| Sheet (item) | 0.42 spring | .presentationDetents([.fraction(0.6), .large]) | UIImpactFeedbackGenerator(medium) sur ouverture |
| Favori (cœur) | 0.18 | scale 1→1.25→1 + symbolEffect .bounce | selection |
| Ajout wishlist | 0.22 | fall + confetti léger (symbolEffect) | success |
| Rotation terminée | — | badge → warning, red dot | notification (si autorisé) |
| Erreur réseau | 0.3 | red border + retry | error |

---

## 3. Navigation & hiérarchie

### 3.1 Structure

```
App (single window)
└── TabView (4 onglets, SF Symbols, dark)
    ├── Tab 1: Shop (Explore) — NavigationStack
    │   └── .searchable (global, position .navigationBarDrawer)
    │   └── Toolbar: bouton Filtres (slider.horizontal.3), bouton Notification (clock.arrow.circlepath)
    ├── Tab 2: Wishlist (Organize) — NavigationStack
    │   └── .searchable (recherche dans la wishlist uniquement)
    │   └── Toolbar: bouton Modifier (trash / checkmark)
    ├── Tab 3: Bundles (Soon) — NavigationStack
    │   └── .searchable (filtré bundles)
    └── Tab 4: Settings — NavigationStack
        └── Form (toggle push, toggle haptics, à propos, lien déploiement)

TabView styling:
  .toolbarBackground(.ultraThinMaterial, for: .tabBar)
  .tint(.accent.blue)  // sélection bleue Apple
```

### 3.2 Onglet Shop (Explorer) — composition

```
NavigationStack
├── .navigationTitle("RL Shop")  // Large Title
├── .searchable($query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Rechercher un item")
├── Content: ScrollView (vertical, LazyVGrid)
│   ├── Section: Hero (rotation active) — temps restant + bouton "Tout voir"
│   ├── Section: Filtres (scroll horizontal de chips) — Type / Rareté / Couleur (paint)
│   ├── Section: Grille 2 colonnes (LazyVGrid, adaptive)
│   └── Composition par item: mini-détail → sheet (pas de push)
```

Comportements:
- Scrolling: .scrollIndicators(.hidden) sur la grille.
- Grille: LazyVGrid(columns: [GridItem(.flexible), GridItem(.flexible)], spacing 12).
- Un item tap → `.sheet(item: $selectedItem)` avec `.presentationDetents([.fraction(0.6), .large])`.
- Bouton Filtres (toolbar) ouvre `.sheet` Filtres avec `.presentationDetents([.medium, .large])`.
- Bouton Notification ouvre `.sheet` Notifications (rotations/perso).

### 3.3 Détail item (sheet)

```
.sheet(item: $selectedItem)
└── NavigationStack (dans la sheet)
    ├── .navigationTitle(item.name).navigationBarTitleDisplayMode(.inline)
    ├── Toolbar: bouton Fermer (xmark), bouton Favori (heart / heart.fill)
    ├── Body:
    │   ├── HERO image (artwork plein)
    │   ├── Badge prix crédits (orange) + bouton favori chevron
    │   ├── Rareté + type + paint (chips)
    │   ├── Description (si dispo)
    │   ├── Stats (si dispo) — à implémenter
    │   └── Section "Wishlist" — toggle local
    └── .presentationBackground(.regularMaterial) ou .background(.elev1)
```

Détails sheet:
- `.presentationDetents([.fraction(0.6), .large])` par défaut (0.6 = aperçu compact).
- `.presentationDragIndicator(.visible)`.
- `.interactiveDismissDisabled(false)` (dismissible par swipe).

---

## 4. Composants

### 4.1 Card (ItemCard) — 2 colonnes
```
VStack
├── ZStack (tile):
│   ├── Artwork (AsyncImage, aspect fill, ~1:1)
│   ├── Pastille paint (top-left, si paint)
│   └── Chip timer (bottom-right, si endDate) — mono, "2d 13h"
├── HStack (footer):
│   ├── VStack: Nom (headline, 2 lignes max, truncation), Type (caption secondary), Rareté (dot + label)
│   └── Spacer + Badge prix (bouton crédits, orange.soft)
```

Structure minimale de carte (grille 2 col):
- Ratio tile ~1:1 (artwork couvre toute la largeur).
- Bordure rareté 1.5pt sur le tile (pas sur toute la carte).
- Footer 3 lignes max: nom + type + rareté, prix à droite.
- Tap carte → sheet détail (pas push).

### 4.2 Badge prix (crédits)
```
HStack(spacing: 4)
├── Image(systemName: "creditcard.fill") // ou "bitcoinsign.circle.fill"? — crédits RL = pièce
│   -- Utiliser "dollarsign.circle.fill" pour Arabie? Non: "creditcard" n'est pas un crédit.
│   -- Choisir "♛" custom? Pour l'instant SF Symbol "creditcard" proche; alternative
│   -- custom Asset "Credits" (SVG official RL) si la fidélité est requise.
└── Text("\(price)")
Style: .font(.callout), .foregroundStyle(.accent.orange), .padding(.horizontal 10, .vertical 6),
       .background(Capsule().fill(.accent.orange.opacity(0.12)))
```

### 4.3 Chips (filtres)
- Single-select par catégorie (Type, Rareté, Couleur).
- ScrollView horizontal, .scrollIndicators(.hidden).
- Selected: fond accent.blue, texte blanc; unselected: fond elev2, texte label.secondary.
- Tap → haptic .selection léger + ré-applique la grille (état immédiat).

### 4.4 Hero (rotation active)
```
VStack(alignment: .leading)
├── HStack: "Rotation active" (title2) + Spacer + TimeChip (mono, warning si < 2h)
├── Card hero (grande, full width): artwork, nom, prix, bouton "Voir" → sheet détail
└── Bouton "Tout voir" (chevron.right) → grille complète
```

### 4.5 Empty state
```
VStack (centré)
├── Image(systemName: "magnifyingglass") 40pt, label.tertiary
├── "Aucun item trouvé" (headline)
├── "Changez de recherche ou effacez les filtres." (body secondary)
└── Bouton "Effacer les filtres" (borderedProminent, accent.blue)
```

---

## 5. Wishlist (Organize)

### 5.1 Écran
```
NavigationStack
├── .navigationTitle("Wishlist")
├── @Searchable ($query) — filtre la wishlist locale
├── Content: ScrollView + LazyVGrid 2 colonnes (mêmes cartes)
│   ├── Section stats: "X items · Y crédits estimés" (caption secondary)
│   └── Cartes non-souhaitées = grisées (opacity 0.4) + cœur outline
└── Toolbar: bouton Modifier (trash / checkmark) → mode édition (checkmarks Delete)
```

Behavior:
- Cœur sur carte: toggle wishlist local (UserDefaults / SwiftData).
- Mode édition: les cartes deviennent des lignes avec checkmark; bouton "Supprimer la sélection".
- Push détail: même sheet que Shop (mais .large par défaut ici ? — oui, pour la lecture).
- Stats en header: nombre + crédits estimés (somme des prix), recalculés à chaque toggle.

### 5.2 Données
- Wishlist = [Item] (SwiftData, @Model).
- Persistance: SwiftData (iOS 17+) — storeView, .modelContainer(for: Item.self).
- Sync future: CloudKit (facultatif) — hors scope v1.

---

## 6. Widget iOS

### 6.1 Config
- Target Widget (WidgetKit, Extension).
- Kinds: FeaturedItemWidget (small), ShopPreviewWidget (medium).
- Timeline: .timeline(entries, policy: .after(...)) — 30 min par défaut; refresh si rotation.
- Fichier: WidgetBundle { ShopWidgetSmall(); ShopWidgetMedium() }
- Présenté pour: Home Screen, Lock Screen (optionnel), StandBy (optionnel).

### 6.2 Small (1 item)
```
VStack (2x2, padding 12)
├── Grip: nom item (headline, 2 lignes max)
├── Artwork (rounded, ~44pt)
├── Badge crédits (orange.soft, callout) + cœur si wishlist
└── Foot: temps restant (caption 2, mono)
```

### 6.3 Medium (2 items)
```
HStack
├── Colonne 1: item "Featured" (nom + artwork + prix)
└── Colonne 2: item n°2 (nom + artwork + prix) + footer "Rotation dans 4h 12m"
Padding 16, fond .background(.elev1) (pas de material widget pour lisibilité),
bordure rareté sur chaque tile.
```

### 6.4 Styles
- Fond widget: .containerBackground(for: .widget) { Color(bg.oled) } (iOS 17).
- Liens: Link(destination:) sur chaque carte → deep link vers rlcompanion://shop/item/<id>.
- URL Scheme: rlcompanion:// (Info.plist, CFBundleURLTypes).
- Accents: blue/orange identiques au design system.

---

## 7. Modèle de données & API

### 7.1 Modèle (SwiftData)
```
@Model final class Item {
  var id: String
  var name: String
  var type: String
  var rarity: String
  var price: Int
  var paint: String?
  var imageURL: URL?
  var endDate: Date?
  var shop: String
  var isWishlisted: Bool = false
}
```

### 7.2 API (backend existant)
- GET /api/shop (JSON) — items + rotation + bundles.
- GET /api/catalogue — items étendus.
- Cache: URLSession + URLCache (30 jours images, NetworkFirst pour shop).
  Implémentation native: NSCache / URLCache, pas de lib tierce.

---

## 8. Accessibilité

- Dynamic Type: L/M par défaut; tout le layout scale (pas de fixed sizes sur textes).
- Bold Text: respecté (font weights statiques, pas de bold forcé).
- Reduce Motion: remplace bounce/confetti par fade; désactive hero marquee.
- VoiceOver: labels "Prix: 600 crédits", "Rareté: Black Market", "Ajouter à la wishlist".
- Contrast: textes >= 4.5:1 sur fonds; chips >= 3:1.
- Touch: target >= 44pt (exceptions: chips > 36pt, time chip > 30pt avec padding).

---

## 9. États

| État | Visuel | Comportement |
|---|---|---|
| Chargement | ProgressView (centré) + skeletons (capacity) | ProgressionView tint accent |
| Erreur réseau | VStack: icône icloud.slash, texte, bouton Réessayer | Haptic error + retry |
| Vide (filtres) | EmptyState (4.5) | Bouton effacer filtres |
| Offline (PWA) | Bandeau .banner (orange.soft) "Hors ligne — données du 14 sept" | URLCache sert le cache |
| Rotation terminée | Badge warning sur l'item + red dot | Timeline refresh |

---

## 10. Micro-decisions (validées ou supposées)

- Sheet vs push pour détail: SHEET (0.6/large) — meilleur pour feuilleter la grille.
- Wishlist dans TabView (onglet dédié) + icône cœur sur cartes.
- Détail wishlist = même sheet, mais .large par défaut (lecture).
- Bouton Filtres = sheet .medium/.large (pas de menu popover).
- SF Symbol pour "crédits": à confirmer — "creditcard.fill" ou asset custom Credits (SVG RL).
- FAB (bouton flottant) non utilisé; toolbar = iOS natif.
- Favori (cœur) = item wishlist (pas d'onglet séparé "Favoris").
- Bundles: onglet séparé (futur), pas de section dans Shop.

---

## 11. Flux utilisateur (3 parcours)

1. Parcours quotidien (Shop):
   Ouvrir app → Hero rotation + temps restant → feuilleter grille 2 col → taper
   item → sheet 0.6 → lire prix/rareté → ajouter à la wishlist → fermer → continuer.

2. Recherche:
   Pull search (navigationBarDrawer) → taper "Draco" → grille filtrée → tap item
   → sheet → favori. Haptic selection sur chaque caractère (léger).

3. Wishlist + widget:
   Ouvrir Wishlist → voir stats → taper cœur pour retirer → widget Home mis à
   jour (timeline refresh) → apporter au jeu pour acheter.

---

## 12. Notes techniques / implémentation

- SwiftUI minimum 17.0; xcodebuild -scheme RLCompanion -destination iOS Simulator.
- Pas de dépendances tierces (100% SwiftUI/WidgetKit/SwiftData).
- Assets: app icon (SVG → PNG), credits icon (SVG official), artwork remote (imageURL).
- NavigationStack pushes restent dans le stack; sheets sont modales.
- .searchable réutilisé 3 fois (Shop, Wishlist, Bundles) → vue générique SearchableList.

---

## 13. Checklist de conformité HIG

- [x] NavigationStack + grand titre (Shop, Wishlist, Bundles, Settings)
- [x] .searchable native (3 onglets)
- [x] TabView avec SF Symbols
- [x] Sheets modales .presentationDetents([.fraction(0.6), .large])
- [x] Haptics (selection, success, error, medium)
- [x] Dark mode OLED #141416
- [x] Matériaux .ultraThinMaterial (tab bar, sheets, nav bar)
- [x] Accents Blue #4DA3FF / Orange #FF9F2E (pas de cyan)
- [x] Bordures de rareté (BM, Exotic, Import, VR, Rare)
- [x] Grille 2 colonnes fluide
- [x] Carte détail + badge prix crédits
- [x] Vue Wishlist (Organize)
- [x] Widget Small + Medium (WidgetKit)
- [x] URL Scheme rlcompanion:// (deep links)
- [x] Accessibilité (Dynamic Type, VoiceOver, Reduce Motion, contrast)