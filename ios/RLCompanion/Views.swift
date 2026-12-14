//
//  Views.swift
//  RLCompanion
//
//  Premium native iPhone catalog experience.
//

import SwiftUI
import UIKit

/// Item art ships in the app bundle under `shop-img/`, baked from the same
/// rotation as the bundled `shop.json`. Reading it locally keeps tiles correct
/// when the mirror is unreachable or is still serving an older snapshot, and
/// saves a network round trip per tile.
final class BundledArtwork {
    static let shared = BundledArtwork()
    private let cache = NSCache<NSString, UIImage>()
    private init() { cache.countLimit = 400 }

    func image(for path: String?) -> UIImage? {
        guard let path, !path.isEmpty else { return nil }
        let name = (path as NSString).lastPathComponent
        if let cached = cache.object(forKey: name as NSString) { return cached }
        let stem = (name as NSString).deletingPathExtension
        guard let url = Bundle.main.url(forResource: stem, withExtension: "avif", subdirectory: "shop-img"),
              let image = UIImage(contentsOfFile: url.path) else { return nil }
        cache.setObject(image, forKey: name as NSString)
        return image
    }
}

final class RLImageCache {
    static let shared = RLImageCache()
    private let cache = NSCache<NSString, UIImage>()
    private init() { cache.countLimit = 250 }
    func image(forKey key: String) -> UIImage? { cache.object(forKey: key as NSString) }
    func setImage(_ image: UIImage, forKey key: String) { cache.setObject(image, forKey: key as NSString) }
}

// MARK: - Main shell

public struct MainTabView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var selectedTab: Int
    @State private var isWishlistPresented: Bool
    @State private var isSettingsPresented: Bool

    public init() {
        let initialTab = Int(ProcessInfo.processInfo.environment["RL_SELECTED_TAB"] ?? "") ?? UserDefaults.standard.integer(forKey: "rl_debug_selected_tab")
        _selectedTab = State(initialValue: initialTab)
        let initialWishlist = ProcessInfo.processInfo.environment["RL_SHOW_WISHLIST"] == "1"
        _isWishlistPresented = State(initialValue: initialWishlist)
        let initialSettings = ProcessInfo.processInfo.environment["RL_SHOW_SETTINGS"] == "1"
        _isSettingsPresented = State(initialValue: initialSettings)
    }

    public var body: some View {
        TabView(selection: $selectedTab) {
            CatalogNavigation(title: "Featured", prompt: "Search Featured", items: viewModel.featuredItems, mode: .featured, isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented).tag(0).tabItem { Label("Featured", systemImage: "sparkles") }
            CatalogNavigation(title: "Supersonic", prompt: "Search Supersonic", items: viewModel.dailyItems, mode: .daily, isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented).tag(1).tabItem { Label("Supersonic", systemImage: "clock") }
            CollabsNavigation(isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented).tag(2).tabItem { Label("Collabs", systemImage: "person.2") }
            BundlesNavigation(isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented).tag(3).tabItem { Label("Bundles", systemImage: "square.stack") }
            CatalogNavigation(title: "RLCS", prompt: "Search RLCS", items: viewModel.rlcsItems, mode: .rlcs, isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented).tag(4).tabItem { Label("RLCS", systemImage: "trophy") }
        }
        .tint(RLColor.rlBlue)
        .environmentObject(viewModel)
        .withTheme(viewModel.currentTheme)
        .sheet(isPresented: $isWishlistPresented) { WishlistFullPageView().environmentObject(viewModel).withTheme(viewModel.currentTheme) }
        .sheet(isPresented: $isSettingsPresented) { SettingsFullPageView().environmentObject(viewModel).withTheme(viewModel.currentTheme) }
        .sheet(item: $viewModel.selectedDetailItem) { item in ItemDetailSheet(item: item).environmentObject(viewModel).withTheme(viewModel.currentTheme) }
        .fullScreenCover(item: $viewModel.selectedBundle) { bundle in BundleDetailFullView(bundle: bundle).environmentObject(viewModel).withTheme(viewModel.currentTheme) }
        .task {
            await viewModel.fetchShop()
            if ProcessInfo.processInfo.environment["RL_SHOW_BUNDLE_DETAIL"] == "1" {
                viewModel.selectedBundle = viewModel.bundleItems.first
            } else if ProcessInfo.processInfo.environment["RL_SHOW_ITEM_DETAIL"] == "1" {
                viewModel.selectedDetailItem = viewModel.featuredItems.first
            }
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            Task { await viewModel.fetchShop() }
        }
    }
}

private enum CatalogMode { case featured, daily, rlcs }

private struct CatalogNavigation: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    let title: String
    let prompt: String
    let items: [ShopItem]
    let mode: CatalogMode
    @Binding var isWishlistPresented: Bool
    @Binding var isSettingsPresented: Bool

    var body: some View {
        NavigationStack {
            CatalogView(title: title, subtitle: subtitle, items: items, mode: mode)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.large)
                .searchable(text: $viewModel.searchQuery, prompt: prompt)
                .toolbar { CatalogToolbar(isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented, wishlistCount: viewModel.wishlistIDs.count) }
        }
    }

    private var subtitle: String {
        switch mode {
        case .featured: return "A considered selection from today’s shop"
        case .daily: return "Available until the next rotation at 21:00"
        case .rlcs: return "Official team items and esports collections"
        }
    }
}

private struct CollabsNavigation: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Binding var isWishlistPresented: Bool
    @Binding var isSettingsPresented: Bool

    var body: some View {
        NavigationStack {
            CollabsView()
                .navigationTitle("Collabs")
                .navigationBarTitleDisplayMode(.large)
                .searchable(text: $viewModel.searchQuery, prompt: "Search collaborations")
                .toolbar { CatalogToolbar(isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented, wishlistCount: viewModel.wishlistIDs.count) }
        }
    }
}

private struct BundlesNavigation: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Binding var isWishlistPresented: Bool
    @Binding var isSettingsPresented: Bool

    var body: some View {
        NavigationStack {
            BundlesTabContent()
                .navigationTitle("Bundles")
                .navigationBarTitleDisplayMode(.large)
                .searchable(text: $viewModel.searchQuery, prompt: "Search bundles")
                .toolbar { CatalogToolbar(isWishlistPresented: $isWishlistPresented, isSettingsPresented: $isSettingsPresented, wishlistCount: viewModel.wishlistIDs.count) }
        }
    }
}

private struct CatalogToolbar: ToolbarContent {
    @Binding var isWishlistPresented: Bool
    @Binding var isSettingsPresented: Bool
    let wishlistCount: Int

    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            Button { isWishlistPresented = true; RLHaptics.selection() } label: {
                Image(systemName: wishlistCount > 0 ? "heart.fill" : "heart")
            }
            .accessibilityLabel(wishlistCount > 0 ? "Wishlist, \(wishlistCount) items" : "Wishlist")
            Button { isSettingsPresented = true; RLHaptics.selection() } label: { Image(systemName: "gearshape") }.accessibilityLabel("Settings")
        }
    }
}

// MARK: - Catalog

public struct ShopSectionGridView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    public let sectionTitle: String
    public let subtitle: String
    public let badge: String
    public let badgeColor: Color
    public let items: [ShopItem]
    public init(sectionTitle: String, subtitle: String, badge: String, badgeColor: Color, items: [ShopItem]) { self.sectionTitle = sectionTitle; self.subtitle = subtitle; self.badge = badge; self.badgeColor = badgeColor; self.items = items }
    public var body: some View { CatalogView(title: sectionTitle, subtitle: subtitle, items: items, mode: .daily).environmentObject(viewModel) }
}

private struct CatalogView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let title: String
    let subtitle: String
    let items: [ShopItem]
    let mode: CatalogMode
    @State private var selectedRarity: Rarity?

    private var visibleItems: [ShopItem] {
        let query = viewModel.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return items.filter { item in
            let matchesQuery = query.isEmpty || item.name.lowercased().contains(query) || item.type.lowercased().contains(query) || (item.paint?.lowercased().contains(query) ?? false)
            return matchesQuery && (selectedRarity == nil || item.rarity == selectedRarity)
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 20) {
                if mode == .featured {
                    ForEach(Array(visibleItems.prefix(2)), id: \.id) { lead in
                        FeaturedLeadView(item: lead)
                    }
                    if visibleItems.count > 2 {
                        CatalogSectionLabel(title: "More from today")
                        CatalogGrid(items: Array(visibleItems.dropFirst(2)))
                    } else if visibleItems.isEmpty {
                        EmptyCatalogView()
                    }
                } else {
                    CatalogIntro(title: title, subtitle: subtitle, itemCount: visibleItems.count)
                    CatalogGrid(items: visibleItems)
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 28)
        }
        .background(LiquidGlassBackgroundView().ignoresSafeArea())
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Menu {
                    Button("All rarities") { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { selectedRarity = nil } }
                    ForEach(availableRarities) { rarity in
                        Button { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { selectedRarity = rarity } } label: {
                            Label(rarity.displayName, systemImage: selectedRarity == rarity ? "checkmark" : "")
                        }
                    }
                } label: { Image(systemName: selectedRarity == nil ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill") }
                .accessibilityLabel("Filter by rarity")
            }
        }
        .refreshable { await viewModel.refreshShop() }
    }

    private var availableRarities: [Rarity] { Rarity.allCases.filter { rarity in items.contains(where: { $0.rarity == rarity }) }.sorted { $0.sortOrder < $1.sortOrder } }
}

private struct CatalogIntro: View {
    @Environment(\.themeTokens) private var tokens
    let title: String
    let subtitle: String
    let itemCount: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(subtitle).font(.subheadline).foregroundStyle(tokens.labelSecondary)
            Text("\(itemCount) items").font(.caption).foregroundStyle(tokens.labelTertiary)
        }
        .padding(.top, 4)
    }
}

private struct CatalogSectionLabel: View {
    @Environment(\.themeTokens) private var tokens
    let title: String
    var body: some View { Text(title).font(.title3.weight(.semibold)).foregroundStyle(tokens.labelPrimary).padding(.top, 2) }
}

public struct InstagramLikeButton: View {
    let isLiked: Bool
    var size: CGFloat = 20
    let action: () -> Void
    @State private var isAnimating = false

    public init(isLiked: Bool, size: CGFloat = 20, action: @escaping () -> Void) {
        self.isLiked = isLiked
        self.size = size
        self.action = action
    }

    public var body: some View {
        Button {
            withAnimation(.spring(response: 0.28, dampingFraction: 0.45, blendDuration: 0)) {
                isAnimating = true
            }
            action()
            RLHaptics.selection()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                isAnimating = false
            }
        } label: {
            Image(systemName: isLiked ? "heart.fill" : "heart")
                .font(.system(size: size, weight: isLiked ? .bold : .medium))
                .foregroundStyle(isLiked ? Color(hex: "FF2D55") : Color.white.opacity(0.92))
                .shadow(color: Color.black.opacity(0.45), radius: 3, x: 0, y: 1.5)
                .scaleEffect(isAnimating ? 1.35 : 1.0)
                .frame(width: 38, height: 38)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

private struct FeaturedLeadView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    let item: ShopItem

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topTrailing) {
                Button {
                    viewModel.selectedDetailItem = item
                    RLHaptics.lightImpact()
                } label: {
                    ZStack(alignment: .topLeading) {
                        Color(hex: "000000")
                        ItemImageView(item: item, maxDimension: 230)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)

                        if let paint = item.paint {
                            PaintChipView(paint: paint, onArtwork: true)
                                .padding(.leading, 12)
                                .padding(.top, 12)
                        }
                    }
                }
                .buttonStyle(.plain)

                InstagramLikeButton(
                    isLiked: viewModel.isWishlisted(id: item.id),
                    size: 24
                ) {
                    viewModel.toggleWishlist(for: item.id)
                }
                .padding(10)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 270)
            .clipped()

            Button {
                viewModel.selectedDetailItem = item
                RLHaptics.lightImpact()
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    Text("FEATURED")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(RLColor.rlBlue)
                        .tracking(0.4)
                    Text(item.displayTitle)
                        .font(.title2.weight(.semibold))
                        .foregroundStyle(tokens.labelPrimary)
                        .lineLimit(2)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 8) {
                        Text(item.type).font(.subheadline).foregroundStyle(tokens.labelSecondary)
                        Spacer()
                        CreditBadgeView(price: item.price, fontSize: 14, iconSize: 13)
                    }
                    .padding(.top, 5)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 18)
                .padding(.vertical, 15)
                .background(tokens.surface)
            }
            .buttonStyle(.plain)
        }
        .background(tokens.surface)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .strokeBorder(tokens.cardBorder, lineWidth: 1)
        )
        .accessibilityElement(children: .contain)
    }
}

private struct CatalogGrid: View {
    let items: [ShopItem]
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]
    var body: some View {
        if items.isEmpty { EmptyCatalogView() } else {
            LazyVGrid(columns: columns, spacing: 12) { ForEach(items, id: \.id) { item in CatalogCard(item: item) } }
        }
    }
}

private struct CatalogCard: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    let item: ShopItem

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topTrailing) {
                Button {
                    viewModel.selectedDetailItem = item
                    RLHaptics.lightImpact()
                } label: {
                    ZStack(alignment: .topLeading) {
                        Color(hex: "000000")
                        ItemImageView(item: item, maxDimension: 132)
                            .padding(12)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)

                        if let paint = item.paint {
                            PaintChipView(paint: paint, onArtwork: true)
                                .padding(.leading, 12)
                                .padding(.top, 12)
                        }
                    }
                }
                .buttonStyle(.plain)

                InstagramLikeButton(
                    isLiked: viewModel.isWishlisted(id: item.id),
                    size: 20
                ) {
                    viewModel.toggleWishlist(for: item.id)
                }
                .padding(6)
            }
            .frame(height: 154)

            Button {
                viewModel.selectedDetailItem = item
                RLHaptics.lightImpact()
            } label: {
                VStack(alignment: .leading, spacing: 5) {
                    HStack(spacing: 6) {
                        Text(item.displayTitle)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(tokens.labelPrimary)
                            .lineLimit(1)
                    }

                    HStack(spacing: 5) {
                        Text(item.type)
                            .font(.caption)
                            .foregroundStyle(tokens.labelSecondary)
                            .lineLimit(1)
                        Spacer()
                        // Items inside a bundle carry no price of their own, so
                        // a "0 credits" pill would just read as a bug.
                        if item.price > 0 {
                            CreditBadgeView(price: item.price, fontSize: 13, iconSize: 12)
                        }
                    }

                    HStack(spacing: 5) {
                        Circle().fill(RLColor.rarityColor(for: item.rarity)).frame(width: 6, height: 6)
                        Text(item.rarity.displayName).font(.caption2).foregroundStyle(tokens.labelTertiary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(11)
                .background(tokens.surfaceSecondary)
            }
            .buttonStyle(.plain)
        }
        .background(tokens.surface)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(tokens.cardBorder, lineWidth: 1)
        )
        .accessibilityElement(children: .contain)
    }
}

private struct EmptyCatalogView: View {
    @Environment(\.themeTokens) private var tokens
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: "magnifyingglass").font(.title2).foregroundStyle(.tertiary)
            Text("No items found").font(.headline).foregroundStyle(tokens.labelPrimary)
            Text("Try another search or filter.").font(.subheadline).foregroundStyle(tokens.labelSecondary)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 70)
    }
}

// MARK: - Collabs

private struct CollabsView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @State private var selectedPartner = "All"

    private var visibleItems: [ShopItem] {
        let filtered = viewModel.collabItems.filter { item in
            let query = viewModel.searchQuery.lowercased()
            return query.isEmpty || item.name.lowercased().contains(query) || item.type.lowercased().contains(query)
        }
        if selectedPartner == "All" { return filtered }
        return filtered.filter { partnerName($0.shop ?? "Other") == selectedPartner }
    }

    private var availablePartners: [String] {
        Array(Set(viewModel.collabItems.compactMap { partnerName($0.shop ?? "Other") })).sorted()
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                if !availablePartners.isEmpty {
                    // A segmented control gives each partner ~50pt on a phone
                    // and truncates every label ("Hon…", "Jord…"), so the
                    // partners live in a horizontally scrolling chip row.
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            partnerChip("All")
                            ForEach(availablePartners, id: \.self) { partnerChip($0) }
                        }
                        .padding(.vertical, 2)
                    }
                    .padding(.top, 4)
                }

                if visibleItems.isEmpty {
                    EmptyCatalogView()
                } else {
                    ForEach(visibleItems) { item in
                        BundleListRow(bundle: item)
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 8)
            .padding(.bottom, 28)
        }
        .background(LiquidGlassBackgroundView().ignoresSafeArea())
        .refreshable { await viewModel.refreshShop() }
    }

    private func partnerChip(_ label: String) -> some View {
        let isSelected = selectedPartner == label
        return Button {
            selectedPartner = label
            RLHaptics.selection()
        } label: {
            Text(label)
                .font(.caption.weight(.semibold))
                .lineLimit(1)
                .fixedSize()
                .padding(.horizontal, 13)
                .padding(.vertical, 7)
                .background(
                    isSelected ? RLColor.rlBlue.opacity(0.20) : tokens.surface,
                    in: Capsule()
                )
                .overlay(
                    Capsule().strokeBorder(
                        isSelected ? RLColor.rlBlue.opacity(0.55) : tokens.cardBorder,
                        lineWidth: 1
                    )
                )
                .foregroundStyle(isSelected ? RLColor.rlBlue : tokens.labelSecondary)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? [.isSelected] : [])
    }

    private func partnerName(_ slug: String) -> String {
        [
            "cadillac-blackwing": "Cadillac",
            "lamborghini-doja-cat": "Lamborghini × Doja Cat",
            "jeep-wrangler-tomb-raider": "Jeep × Tomb Raider",
            "chrysler-pacifica": "Chrysler",
            "cybertruck": "Cybertruck",
            "beskar": "Star Wars",
            "bttf": "Back to the Future",
            "mclaren": "McLaren × Daft Punk",
            "five-nights-at-freddy-s": "Five Nights at Freddy’s",
            "nascar-mustang": "NASCAR",
            "scooby-doo": "Scooby-Doo",
            "the-nightmare-before-christmas": "The Nightmare Before Christmas",
            "spider-man": "Spider-Man",
            "honor-duel-rivalry": "Honor Duel Rivalry",
            "volkswagen-golf-ii-gti": "Volkswagen Golf II GTI",
            "mercedes-amg-g-63-one-piece": "Mercedes-AMG G 63 × One Piece",
            "one-piece": "One Piece",
            "lamborghini-temerario-gt3": "Lamborghini Temerario GT3",
            "jordan": "Jordan",
            "ratatouille": "Ratatouille",
            "rocket-league-world-championship": "Rocket League World Championship",
            "rocket-league-worlds-legacy": "Rocket League Worlds Legacy"
        ][slug.lowercased()] ?? slug.replacingOccurrences(of: "-", with: " ").capitalized
    }
}

// MARK: - Bundles

public struct BundlesTabContent: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    public init() {}
    public var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 12) {
                Text("Limited collections with everything included").font(.subheadline).foregroundStyle(.secondary).padding(.top, 4)
                if viewModel.bundleItems.isEmpty { EmptyCatalogView() }
                ForEach(viewModel.bundleItems.filter { matches($0) }) { bundle in BundleListRow(bundle: bundle) }
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 28)
        }
        .background(LiquidGlassBackgroundView().ignoresSafeArea())
        .refreshable { await viewModel.refreshShop() }
    }

    private func matches(_ item: ShopItem) -> Bool {
        let query = viewModel.searchQuery.lowercased()
        return query.isEmpty || item.displayTitle.lowercased().contains(query) || item.contents.contains { $0.name.lowercased().contains(query) }
    }
}

private struct CatalogListRow: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    let item: ShopItem
    var body: some View {
        Button { viewModel.selectedDetailItem = item; RLHaptics.lightImpact() } label: {
            HStack(spacing: 14) {
                ItemImageView(item: item, maxDimension: 64).frame(width: 64, height: 64).background(Color(hex: "000000"), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.displayTitle).font(.subheadline.weight(.semibold)).lineLimit(2)
                    // A paint chip and the item type side by side don't always
                    // fit ("Goal Explosion" + "Titanium White"); stack them
                    // rather than truncating either label.
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 6) {
                            Text(item.type).font(.caption).foregroundStyle(tokens.labelSecondary).lineLimit(1)
                            if let paint = item.paint {
                                PaintChipView(paint: paint)
                            }
                        }
                        VStack(alignment: .leading, spacing: 3) {
                            Text(item.type).font(.caption).foregroundStyle(tokens.labelSecondary).lineLimit(1)
                            if let paint = item.paint {
                                PaintChipView(paint: paint)
                            }
                        }
                    }
                    RarityBadgeView(rarity: item.rarity)
                }
                Spacer(minLength: 6)
                VStack(alignment: .trailing, spacing: 5) { CreditBadgeView(price: item.price, fontSize: 13, iconSize: 12); Image(systemName: "chevron.right").font(.caption).foregroundStyle(tokens.labelTertiary) }
            }
            .padding(12)
            .background(tokens.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(tokens.cardBorder, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }
}

private struct BundleListRow: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    let bundle: ShopItem
    var body: some View {
        Button { viewModel.selectedBundle = bundle; RLHaptics.lightImpact() } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 14) {
                    ItemImageView(item: bundle, maxDimension: 72)
                        .frame(width: 72, height: 72)
                        .background(Color(hex: "000000"))
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 5) {
                        Text(bundle.displayTitle).font(.headline).lineLimit(2)
                        if !bundle.contents.isEmpty {
                            Text("\(bundle.contents.count) items included").font(.subheadline).foregroundStyle(tokens.labelSecondary)
                        }
                        CreditBadgeView(price: bundle.price)
                        if let separate = bundle.separateTotal, let savings = bundle.savings, savings > 0 {
                            BundleSavingsLabel(separateTotal: separate, savings: savings)
                        }
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(tokens.labelTertiary)
                }
                if !bundle.contents.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(bundle.contents) { subItem in
                                BundleContentPreview(subItem: subItem)
                            }
                        }
                    }
                }
            }
            .padding(14)
            .background(tokens.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .strokeBorder(tokens.cardBorder, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }
}

private struct BundleContentPreview: View {
    @Environment(\.themeTokens) private var tokens
    let subItem: BundleSubItem
    var body: some View {
        HStack(spacing: 6) {
            BundleSubItemImage(subItem: subItem)
            Text(subItem.name)
                .font(.caption.weight(.medium))
                .foregroundStyle(tokens.labelPrimary)
                .lineLimit(1)
        }
        .padding(.horizontal, 9)
        .padding(.vertical, 6)
        .background(tokens.surfaceSecondary, in: Capsule())
        .overlay(Capsule().strokeBorder(tokens.cardBorder, lineWidth: 0.8))
    }
}

private struct BundleSubItemImage: View {
    let subItem: BundleSubItem
    var body: some View {
        if let image = resolveImage() {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .frame(width: 22, height: 22)
        } else if let url = subItem.resolvedImageURL {
            AsyncImage(url: url) { phase in
                if let img = phase.image {
                    img.resizable().scaledToFit().frame(width: 22, height: 22)
                } else {
                    rarityDot
                }
            }
        } else {
            rarityDot
        }
    }

    private var rarityDot: some View {
        Circle()
            .fill(subItem.rarity.map { RLColor.rarityColor(for: $0) } ?? .secondary)
            .frame(width: 8, height: 8)
    }

    private func resolveImage() -> UIImage? {
        if let bundled = BundledArtwork.shared.image(for: subItem.image) {
            return bundled
        }
        guard let path = subItem.image, !path.isEmpty else { return nil }
        let base = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
        let firstPart = base.split(separator: ".").first.map(String.init) ?? base
        let candidates = [
            path,
            base,
            "img-\(base)",
            "art-\(base)",
            firstPart,
            "img-\(firstPart)",
            "art-\(firstPart)",
            subItem.id
        ]
        return candidates.compactMap { UIImage(named: $0) }.first
    }
}

// MARK: - Shared image presentation

public struct ItemImageView: View {
    public let item: ShopItem
    public var maxDimension: CGFloat?
    public init(item: ShopItem, maxDimension: CGFloat? = nil) { self.item = item; self.maxDimension = maxDimension }

    public var body: some View {
        if let image = resolveLocalImage() {
            Image(uiImage: image)
                .resizable()
                .scaledToFit()
                .frame(maxWidth: maxDimension, maxHeight: maxDimension)
        } else if let url = item.resolvedImageURL {
            AsyncImage(url: url) { phase in
                switch phase {
                case .success(let image):
                    image.resizable().scaledToFit().frame(maxWidth: maxDimension, maxHeight: maxDimension)
                case .empty:
                    ProgressView()
                default:
                    placeholder
                }
            }
        } else {
            placeholder
        }
    }

    private var placeholder: some View {
        Image(systemName: "photo").font(.title2).foregroundStyle(.tertiary)
    }
    private func resolveLocalImage() -> UIImage? {
        if let bundled = BundledArtwork.shared.image(for: item.image) {
            return bundled
        }
        guard let path = item.image, !path.isEmpty else {
            return UIImage(named: item.id)
        }
        let base = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
        let firstPart = base.split(separator: ".").first.map(String.init) ?? base
        let candidates = [
            path,
            base,
            "img-\(base)",
            "art-\(base)",
            firstPart,
            "img-\(firstPart)",
            "art-\(firstPart)",
            item.id
        ]
        return candidates.compactMap { UIImage(named: $0) }.first ?? UIImage(named: item.id)
    }
}

// MARK: - Wishlist

public struct WishlistFullPageView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @Environment(\.dismiss) private var dismiss
    public init() {}
    public var body: some View {
        NavigationStack {
            Group {
                if viewModel.wishlistedItems.isEmpty { EmptyWishlistView() }
                else {
                    ScrollView { LazyVStack(spacing: 12) { WishlistSummary(); ForEach(viewModel.wishlistedItems) { CatalogListRow(item: $0) } }.padding(16) }
                }
            }
            .background(LiquidGlassBackgroundView().ignoresSafeArea())
            .navigationTitle("Wishlist")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Done") { dismiss() } }
                if !viewModel.wishlistedItems.isEmpty { ToolbarItem(placement: .topBarTrailing) { Button("Clear", role: .destructive) { viewModel.clearWishlist() } } }
            }
            .sheet(item: $viewModel.selectedDetailItem) { ItemDetailSheet(item: $0).environmentObject(viewModel) }
        }
        .preferredColorScheme(viewModel.colorScheme)
    }
}

private struct WishlistSummary: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 3) { Text("TRACKED ITEMS").font(.caption.weight(.semibold)).foregroundStyle(tokens.labelSecondary); Text("\(viewModel.wishlistedItems.count) items in your list").font(.subheadline).foregroundStyle(tokens.labelSecondary) }
            Spacer(); CreditBadgeView(price: viewModel.wishlistTotalCredits, fontSize: 17, iconSize: 14)
        }
        .padding(16).background(tokens.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(tokens.cardBorder, lineWidth: 1))
    }
}

private struct EmptyWishlistView: View {
    var body: some View {
        ContentUnavailableView("No Wishlist Items", systemImage: "heart", description: Text("Save items from the shop to keep track of them here."))
    }
}

// MARK: - Settings

public struct SettingsFullPageView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @Environment(\.dismiss) private var dismiss
    @AppStorage("notif_rotation_alert") private var notifRotationAlert = true
    @AppStorage("notif_wishlist_alert") private var notifWishlistAlert = true
    @AppStorage("haptic_feedback_enabled") private var hapticsEnabled = true
    public init() {}
    public var body: some View {
        NavigationStack {
            List {
                Section("Appearance") {
                    Picker("Theme", selection: $viewModel.currentTheme) {
                        ForEach(AppTheme.allCases) { Text($0.displayName).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                .listRowBackground(tokens.surface)
                Section("Notifications") {
                    Toggle("Daily reset alert", isOn: $notifRotationAlert)
                    Toggle("Wishlist alerts", isOn: $notifWishlistAlert)
                    Toggle("Haptic feedback", isOn: $hapticsEnabled)
                }
                .listRowBackground(tokens.surface)
                Section("Shop") {
                    LabeledContent("Reset time", value: "21:00 (Paris / Rome)")
                    LabeledContent("Data source", value: "rlshop.gg")
                    LabeledContent("Status", value: viewModel.isOffline ? "Offline" : "Live")
                }
                .listRowBackground(tokens.surface)
                Section("Storage") {
                    LabeledContent("Catalog cache", value: viewModel.diskCacheSizeFormatted)
                    Button("Clear catalog cache", role: .destructive) { viewModel.clearDiskCache() }
                }
                .listRowBackground(tokens.surface)
                Section { Text("RL Companion").foregroundStyle(tokens.labelSecondary); Text("A quiet way to browse the Rocket League shop.").font(.footnote).foregroundStyle(tokens.labelTertiary) }
                .listRowBackground(tokens.surface)
            }
            .scrollContentBackground(.hidden)
            .background(tokens.canvas.ignoresSafeArea())
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.large)
            .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Done") { dismiss() } } }
        }
        .preferredColorScheme(viewModel.colorScheme)
    }
}

// MARK: - Detail presentations

public struct BundleDetailFullView: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @Environment(\.dismiss) private var dismiss
    public let bundle: ShopItem
    public init(bundle: ShopItem) { self.bundle = bundle }
    public var body: some View {
        NavigationStack {
            ScrollView { VStack(alignment: .leading, spacing: 20) {
                ItemImageView(item: bundle, maxDimension: 250).frame(maxWidth: .infinity).frame(height: 220).background(Color(hex: "000000"), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                VStack(alignment: .leading, spacing: 7) {
                    Text(bundle.displayTitle).font(.title2.weight(.semibold))
                    Text("Bundle · \(bundle.contents.count) items").foregroundStyle(tokens.labelSecondary)
                    CreditBadgeView(price: bundle.price, fontSize: 18, iconSize: 14)
                    if let separate = bundle.separateTotal, let savings = bundle.savings, savings > 0 {
                        BundleSavingsLabel(separateTotal: separate, savings: savings, fontSize: 14)
                    }
                }
                Text("Included items (\(bundle.contents.count))").font(.title3.weight(.semibold)).padding(.top, 8)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                    ForEach(bundle.contents) { subItem in
                        CatalogCard(item: subItem.asShopItem)
                    }
                }
                Button(viewModel.isWishlisted(id: bundle.id) ? "Remove from Wishlist" : "Save to Wishlist") { viewModel.toggleWishlist(for: bundle.id) }.buttonStyle(.borderedProminent).tint(RLColor.rlBlue)
            }.padding(20) }
            .background(LiquidGlassBackgroundView().ignoresSafeArea())
            .navigationTitle("Bundle")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
        }
        .preferredColorScheme(viewModel.colorScheme)
    }
}



public struct ItemDetailSheet: View {
    @EnvironmentObject private var viewModel: ShopViewModel
    @Environment(\.themeTokens) private var tokens
    @Environment(\.dismiss) private var dismiss
    public let item: ShopItem
    public init(item: ShopItem) { self.item = item }
    public var body: some View {
        NavigationStack {
            ScrollView { VStack(alignment: .leading, spacing: 20) {
                ItemImageView(item: item, maxDimension: 280).frame(maxWidth: .infinity).frame(height: 250).background(Color(hex: "000000"), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                VStack(alignment: .leading, spacing: 7) { Text(item.displayTitle).font(.title2.weight(.semibold)); Text(item.paint.map { "\(item.type) · \($0)" } ?? item.type).font(.subheadline).foregroundStyle(tokens.labelSecondary); HStack { RarityBadgeView(rarity: item.rarity); Spacer(); if item.price > 0 { CreditBadgeView(price: item.price, fontSize: 18, iconSize: 14) } } }
                Divider()
                Button(viewModel.isWishlisted(id: item.id) ? "Remove from Wishlist" : "Save to Wishlist") { viewModel.toggleWishlist(for: item.id) }.buttonStyle(.borderedProminent).tint(RLColor.rlBlue)
            }.padding(20) }
            .background(LiquidGlassBackgroundView().ignoresSafeArea())
            .navigationTitle("Item")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .preferredColorScheme(viewModel.colorScheme)
    }
}
