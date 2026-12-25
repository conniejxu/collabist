import SwiftUI
import Supabase

// MARK: - Partner media (Dec 25, 2026)
// Brands a store carries share their photos and videos through a private web link (thecollabist.app/media.html?k=...),
// and choose how the store may use each file: its social posts, its emails and website, or paid ads, with a credit,
// an optional end date, and notes. This is the owner side for iPhone, iPad, and Mac: make links, see what came in.
// A partner brand that has its own Collabist account sees "Stores using your media" and opens its page on the web.
// Server: collabist-partner-media/backend/1_up.sql (collabist_partner_media_*, private bucket "partner-media").
// Nothing shows until that's live: the Brand row only appears once its call succeeds.
// Notices: kind "partner_media" (a partner shared or withdrew files) opens this page.

enum PartnerMedia {
    static let bucket = "partner-media"
    static let noticeKinds: Set<String> = ["partner_media"]
    static func link(_ key: UUID) -> URL { URL(string: "https://thecollabist.app/media.html?k=\(key.uuidString.lowercased())")! }
    static func words(_ e: Error, _ other: String = "We couldn't do that. Try again in a minute.") -> String { ProductReviews.words(e, other) }
    static func day(_ s: String?) -> String {
        guard let s else { return "" }
        let i = DateFormatter(); i.locale = Locale(identifier: "en_US_POSIX"); i.timeZone = TimeZone(identifier: "America/New_York"); i.dateFormat = "yyyy-MM-dd"
        guard let d = i.date(from: String(s.prefix(10))) else { return "" }
        let o = DateFormatter(); o.locale = Locale(identifier: "en_US_POSIX"); o.dateFormat = "MMM d, yyyy"
        return o.string(from: d)
    }
    /// Files are private: each one downloads once into a temporary folder, so it can be shown, saved, and shared.
    @MainActor static var cache: [String: URL] = [:]
    @MainActor static func file(_ path: String, name: String? = nil) async -> URL? {
        if let u = cache[path], FileManager.default.fileExists(atPath: u.path) { return u }
        guard let d = try? await supabase.storage.from(bucket).download(path: path) else { return nil }
        let ext = path.split(separator: ".").last.map(String.init) ?? "jpg"
        let base = (name.map { ($0 as NSString).deletingPathExtension } ?? "").replacingOccurrences(of: "/", with: "-")
        let u = FileManager.default.temporaryDirectory.appendingPathComponent((base.isEmpty ? UUID().uuidString : base) + "." + ext)
        guard (try? d.write(to: u)) != nil else { return nil }
        cache[path] = u
        return u
    }
}

struct PartnerLink: Decodable, Identifiable, Hashable {
    let id: UUID
    let key: UUID
    let partner_name: String
    var partner_handle: String? = nil
    var contact_email: String? = nil
    var listing_ok = false
    var last_used_at: String? = nil
    var files = 0
    var folders = 0
    var usable = 0
}

struct PartnerFile: Decodable, Identifiable, Hashable {
    struct Uses: Decodable, Hashable { var social = false; var ads = false; var email_web = false }
    let id: UUID
    let kind: String              // image, video, folder
    var path: String? = nil
    var folder_url: String? = nil
    var name: String? = nil
    var seconds: Double? = nil
    let uses: Uses
    var credit: String? = nil
    var use_until: String? = nil
    var notes: String? = nil
    let uploaded_at: String
    let state: String             // ok, expired, withdrawn, hidden
    let partner: String
    var handle: String? = nil
    var agreed_text: String? = nil
    var agreed_at: String? = nil
    var hidden_at: String? = nil
    var title: String { kind == "folder" ? "Folder link" : (name ?? (kind == "video" ? "Video" : "Photo")) }
    var usable: Bool { state == "ok" }
}

struct PartnerStore: Decodable, Hashable { let key: UUID; let store: String; var files = 0 }

// MARK: Brand tab row (shows once the server is live)

struct PartnerMediaRow: View {
    @Environment(AppStore.self) private var store
    @State private var links: [PartnerLink]? = nil
    var body: some View {
        Group {
            if let links {
                NavigationLink { BrandPartnerMediaView() } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "photo.on.rectangle.angled").font(.system(size: 15, weight: .semibold)).foregroundStyle(Brand.card)
                            .frame(width: 30, height: 30).background(Brand.red, in: RoundedRectangle(cornerRadius: 9))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Partner media").font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                            Text(line(links).noStraggler).font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true)
                        }
                        Spacer(minLength: 6)
                        Image(systemName: "chevron.right").font(.caption).foregroundStyle(Brand.red)
                    }
                    .card(padding: 14)
                }
                .buttonStyle(.pressRow)
            }
        }
        .task(id: store.programId) { await load() }
    }
    private func line(_ l: [PartnerLink]) -> String {
        let n = l.reduce(0) { $0 + $1.usable }
        return l.isEmpty ? "Photos and videos from brands you carry, with how you may use them" : "\(n) \(n == 1 ? "file" : "files") you can use from \(l.count) \(l.count == 1 ? "brand" : "brands")"
    }
    private func load() async {
        guard store.live, let p = store.programId else { links = nil; return }
        let r: [PartnerLink]? = try? await supabase.rpc("collabist_partner_media_links", params: ["p": p.uuidString.lowercased()]).execute().value
        if store.programId == p { links = r }
    }
}

// MARK: The page

struct BrandPartnerMediaView: View {
    enum Show: String, CaseIterable, Identifiable { case all = "Everything", ok = "Usable now", social = "Usable for social posts", email = "Usable for emails and website", ads = "Usable for paid ads"; var id: String { rawValue } }
    @Environment(AppStore.self) private var store
    @Environment(\.openURL) private var openURL
    @State private var links: [PartnerLink]? = nil
    @State private var files: [PartnerFile] = []
    @State private var mine: [PartnerStore] = []
    @State private var failed = false
    @State private var making = false
    @State private var partner = "All brands"
    @State private var show: Show = .all
    @State private var opened: PartnerFile? = nil
    @State private var confirmOff: PartnerLink? = nil
    @State private var confirmNew: PartnerLink? = nil
    @State private var note: String? = nil

    private var partners: [String] { Array(Set(files.map(\.partner))).sorted() }
    private var shown: [PartnerFile] {
        files.filter { f in
            (partner == "All brands" || f.partner == partner) && {
                switch show { case .all: return true; case .ok: return f.usable
                case .social: return f.usable && f.uses.social; case .email: return f.usable && f.uses.email_web; case .ads: return f.usable && f.uses.ads }
            }()
        }
    }

    var body: some View {
        Page {
            BackLink(title: "Brand")
            headline("Partner ", "media", size: 34).foregroundStyle(Brand.red)
            Text("Brands you carry can share their photos and videos with you here, and choose how you may use each one. Make a private link for each brand and send it to them. No account needed on their side.".kept)
                .font(.subheadline).foregroundStyle(Brand.mute)
            BrandPicker()
            if !mine.isEmpty { mineCard }
            if let links {
                linksCard(links)
                filesCard
            } else if failed {
                Text("We couldn't load partner media.".kept).font(.subheadline).foregroundStyle(Brand.ink)
                Button("Try again") { Task { await load() } }.buttonStyle(PrimaryButtonStyle())
            } else { ProgressView().frame(maxWidth: .infinity).padding(.vertical, 40) }
        }
        .task(id: store.programId) { links = nil; await load() }
        .refreshable { await load() }
        .sheet(isPresented: $making) { PartnerLinkSheet { key in await load(); copy(key, "Link made and copied. Send it to the brand.") } }
        .sheet(item: $opened) { f in PartnerFileSheet(file: f) { await load() } }
        .confirmationDialog("Turn off this link?", isPresented: Binding(get: { confirmOff != nil }, set: { if !$0 { confirmOff = nil } }), titleVisibility: .visible, presenting: confirmOff) { l in
            Button("Turn off", role: .destructive) { Task { await off(l, newKey: false) } }
        } message: { l in Text("\(l.partner_name) won't be able to add files. What they shared stays here.") }
        .confirmationDialog("Make a new link?", isPresented: Binding(get: { confirmNew != nil }, set: { if !$0 { confirmNew = nil } }), titleVisibility: .visible, presenting: confirmNew) { l in
            Button("Make a new link") { Task { await off(l, newKey: true) } }
        } message: { l in Text("The old link stops working, and \(l.partner_name)'s files stay.") }
        .overlay(alignment: .bottom) {
            if let note { Text(note).font(.footnote.weight(.semibold)).foregroundStyle(Brand.card).padding(.horizontal, 16).padding(.vertical, 10)
                .background(Brand.deep, in: Capsule()).padding(.bottom, 24).transition(.opacity) }
        }
        .trackScreen("Partner media owner")
    }

    private var mineCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Stores using your media").font(.headline).foregroundStyle(Brand.red)
            Text("These stores carry your products and asked for your photos and videos. Open your page to add files or change how they can be used.".kept)
                .font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true)
            ForEach(mine, id: \.key) { m in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.store).font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                        Text("\(m.files) \(m.files == 1 ? "file" : "files") shared").font(.caption).foregroundStyle(Brand.mute)
                    }
                    Spacer()
                    Button("Open your page") { openURL(PartnerMedia.link(m.key)) }.buttonStyle(PrimaryButtonStyle())
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).card()
    }

    private func linksCard(_ links: [PartnerLink]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Partner links").font(.headline).foregroundStyle(Brand.red)
                    Text("Each brand gets its own link. Anyone with it can add files for that brand, so send it only to them.".kept)
                        .font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 8)
                Button("New link") { making = true }.buttonStyle(PrimaryButtonStyle())
            }
            if links.isEmpty {
                Text("No links yet. Make one for each brand whose photos and videos you would love to feature.".kept).font(.caption).foregroundStyle(Brand.mute)
            }
            ForEach(links) { l in
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 6) {
                        Text(l.partner_name).font(.subheadline.weight(.semibold)).foregroundStyle(Brand.ink)
                        if let hd = l.partner_handle { Text(hd).font(.caption).foregroundStyle(Brand.mute) }
                    }
                    Text([
                        "\(l.files) \(l.files == 1 ? "file" : "files")" + (l.folders > 0 ? " and \(l.folders) folder \(l.folders == 1 ? "link" : "links")" : ""),
                        "\(l.usable) you can use now",
                        l.listing_ok ? "listing photos OK for social" : "listing photos not confirmed",
                        l.last_used_at.map { "opened " + PartnerMedia.day($0) } ?? "not opened yet"
                    ].joined(separator: " · ").kept).font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Button("Copy link") { copy(l.key, "Link for \(l.partner_name) copied") }.buttonStyle(PrimaryButtonStyle())
                            ShareLink(item: PartnerMedia.link(l.key), message: Text("Here's your private link to share photos and videos with \(store.brandName).")) { Text("Share") }.buttonStyle(GhostButtonStyle())
                            Button("New link") { confirmNew = l }.buttonStyle(GhostButtonStyle())
                            Button("Turn off") { confirmOff = l }.buttonStyle(GhostButtonStyle())
                        }
                    }
                }
                .padding(.vertical, 6)
                if l.id != links.last?.id { Divider() }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).card()
    }

    private var filesCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("What partners shared").font(.headline).foregroundStyle(Brand.red)
            if files.isEmpty {
                Text("Nothing yet. Files show up here as soon as a brand shares them, and you get a notification.".kept).font(.caption).foregroundStyle(Brand.mute)
            } else {
                HStack(spacing: 10) {
                    Menu { Picker("Brand", selection: $partner) { Text("All brands").tag("All brands"); ForEach(partners, id: \.self) { Text($0).tag($0) } } }
                        label: { Label(partner, systemImage: "line.3.horizontal.decrease").font(.subheadline.weight(.semibold)) }.buttonStyle(GhostButtonStyle())
                    Menu { Picker("Show", selection: $show) { ForEach(Show.allCases) { Text($0.rawValue).tag($0) } } }
                        label: { Text(show.rawValue).font(.subheadline.weight(.semibold)) }.buttonStyle(GhostButtonStyle())
                }
                if shown.isEmpty { Text("Nothing matches.").font(.caption).foregroundStyle(Brand.mute) }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 12) {
                    ForEach(shown) { f in Button { opened = f } label: { PartnerTile(file: f) }.buttonStyle(.plain) }
                }
                Text("Only use a file the way its brand ticked, with its credit. Withdrawn files and files past their date are greyed out, and The Contentist leaves them out.".kept)
                    .font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).card()
    }

    private func copy(_ key: UUID, _ msg: String) {
        #if os(macOS)
        NSPasteboard.general.clearContents(); NSPasteboard.general.setString(PartnerMedia.link(key).absoluteString, forType: .string)
        #else
        UIPasteboard.general.string = PartnerMedia.link(key).absoluteString
        #endif
        flash(msg)
    }
    private func flash(_ m: String) { withAnimation { note = m }; Task { try? await Task.sleep(for: .seconds(2.5)); withAnimation { if note == m { note = nil } } } }

    private func load() async {
        guard store.live, let p = store.programId else { links = []; return }
        let id = p.uuidString.lowercased()
        do {
            async let l: [PartnerLink] = supabase.rpc("collabist_partner_media_links", params: ["p": id]).execute().value
            async let f: [PartnerFile] = supabase.rpc("collabist_partner_media_brand", params: ["p": id]).execute().value
            let (ll, ff) = try await (l, f)
            let mm: [PartnerStore] = (try? await supabase.rpc("collabist_partner_media_mine", params: ["p": id]).execute().value) ?? []
            if store.programId == p { links = ll; files = ff; mine = mm; failed = false }
        } catch { if !Task.isCancelled { failed = links == nil } }
    }
    private struct Off: Encodable { let lid: String; let new_key: Bool }
    private func off(_ l: PartnerLink, newKey: Bool) async {
        do {
            let k: UUID? = try await supabase.rpc("collabist_partner_media_link_off", params: Off(lid: l.id.uuidString.lowercased(), new_key: newKey)).execute().value
            if newKey, let k { copy(k, "New link copied") } else { flash("Link turned off") }
            await load()
        } catch { flash(PartnerMedia.words(error)) }
    }
}

// MARK: Tile

private struct PartnerTile: View {
    let file: PartnerFile
    @State private var thumb: Image? = nil
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack(alignment: .topLeading) {
                Rectangle().fill(Brand.card2).aspectRatio(4 / 5, contentMode: .fit)
                    .overlay { if let thumb { thumb.resizable().scaledToFill() } else if file.kind == "folder" { Image(systemName: "folder").font(.largeTitle).foregroundStyle(Brand.red) } }
                    .clipped()
                if file.kind == "video" { Pill(text: "Video" + (file.seconds.map { " · \(Int($0.rounded()))s" } ?? "")).padding(8) }
            }
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .opacity(file.usable ? 1 : 0.45)
            HStack {
                Text(file.partner).font(.caption.weight(.semibold)).foregroundStyle(Brand.ink)
                Spacer(minLength: 4)
                if !file.usable { Pill(text: PartnerUses.state(file.state), bg: Brand.sand, fg: Brand.sandInk) }
            }
            Text(file.title).font(.caption2).foregroundStyle(Brand.mute).lineLimit(1).truncationMode(.middle)
            PartnerUses(uses: file.uses)
        }
        .task(id: file.id) { await loadThumb() }
    }
    @MainActor private func loadThumb() async {
        guard let p = file.path, let u = await PartnerMedia.file(p, name: file.name) else { return }
        if file.kind == "image" {
            #if os(macOS)
            if let i = NSImage(contentsOf: u) { thumb = Image(nsImage: i) }
            #else
            if let i = UIImage(contentsOfFile: u.path)?.preparingThumbnail(of: CGSize(width: 480, height: 600)) { thumb = Image(uiImage: i) }
            #endif
        } else if file.kind == "video", let i = await VideoFrame.first(u) { thumb = i }
    }
}

/// The three uses, ticked or not, the same everywhere.
struct PartnerUses: View {
    let uses: PartnerFile.Uses
    static func state(_ s: String) -> String { ["withdrawn": "Withdrawn", "expired": "Past its date", "hidden": "Not in use"][s] ?? "" }
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 4) { chips }
            VStack(alignment: .leading, spacing: 4) { chips }
        }
    }
    @ViewBuilder private var chips: some View {
        chip("Social posts", uses.social); chip("Emails and website", uses.email_web); chip("Paid ads", uses.ads)
    }
    private func chip(_ t: String, _ on: Bool) -> some View {
        Text(t).font(.caption2.weight(on ? .semibold : .regular)).strikethrough(!on)
            .foregroundStyle(on ? Brand.sageInk : Brand.mute).padding(.horizontal, 8).padding(.vertical, 3)
            .background(on ? Brand.sage : Color.clear, in: Capsule()).overlay(Capsule().stroke(on ? Color.clear : Brand.line))
            .accessibilityLabel(on ? "\(t): allowed" : "\(t): not allowed")
    }
}

// MARK: One file

private struct PartnerFileSheet: View {
    let file: PartnerFile
    let changed: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var local: URL? = nil
    @State private var confirmDelete = false
    @State private var err: String? = nil
    var body: some View {
        NavigationStack {
            Page {
                if file.kind == "folder", let s = file.folder_url, let u = URL(string: s) {
                    Button("Open folder") { openURL(u) }.buttonStyle(PrimaryButtonStyle())
                } else if let local {
                    if file.kind == "video" { VideoPlayerView(url: local).aspectRatio(9 / 16, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 14)) }
                    else { AsyncImage(url: local) { $0.resizable().scaledToFit() } placeholder: { ProgressView() }.clipShape(RoundedRectangle(cornerRadius: 14)) }
                } else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                Text(file.partner + (file.handle.map { " " + $0 } ?? "")).font(.headline).foregroundStyle(Brand.red)
                Text(file.title).font(.subheadline).foregroundStyle(Brand.ink)
                if !file.usable { Pill(text: PartnerUses.state(file.state), bg: Brand.sand, fg: Brand.sandInk) }
                PartnerUses(uses: file.uses)
                Text(["Credit " + (file.credit ?? file.handle ?? file.partner), file.use_until.map { "until " + PartnerMedia.day($0) } ?? "no end date"].joined(separator: ", ").kept)
                    .font(.caption).foregroundStyle(Brand.mute)
                if let n = file.notes { Text("“\(n)”").font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true) }
                if let a = file.agreed_text {
                    DisclosureGroup("What \(file.partner) agreed to") {
                        Text(a + "\n" + PartnerMedia.day(file.agreed_at)).font(.caption).foregroundStyle(Brand.mute).fixedSize(horizontal: false, vertical: true).textSelection(.enabled)
                    }.font(.caption.weight(.semibold)).tint(Brand.red)
                }
                if let err { Text(err.kept).font(.caption).foregroundStyle(Brand.red) }
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        if let local, file.state != "withdrawn" { ShareLink(item: local) { Text("Save or share") }.buttonStyle(PrimaryButtonStyle()) }
                        if file.state != "withdrawn" { Button(file.hidden_at == nil ? "Don't use" : "Use again") { Task { await hide(file.hidden_at == nil) } }.buttonStyle(GhostButtonStyle()) }
                        Button("Delete") { confirmDelete = true }.buttonStyle(GhostButtonStyle())
                    }
                }
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .navigationTitle(file.kind == "video" ? "Video" : file.kind == "folder" ? "Folder link" : "Photo")
            #if !os(macOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .confirmationDialog("Delete this file?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { Task { await delete() } }
            } message: { Text("This can't be undone.") }
        }
        .task { if let p = file.path { local = await PartnerMedia.file(p, name: file.name) } }
    }
    private struct Hide: Encodable { let mid: String; let hide: Bool }
    private func hide(_ h: Bool) async {
        do { try await supabase.rpc("collabist_partner_media_hide", params: Hide(mid: file.id.uuidString.lowercased(), hide: h)).execute(); await changed(); dismiss() }
        catch { err = PartnerMedia.words(error) }
    }
    private func delete() async {
        do {
            let path: String? = try await supabase.rpc("collabist_partner_media_delete", params: ["mid": file.id.uuidString.lowercased()]).execute().value
            if let path { _ = try? await supabase.storage.from(PartnerMedia.bucket).remove(paths: [path]) }
            await changed(); dismiss()
        } catch { err = PartnerMedia.words(error) }
    }
}

// MARK: New link

private struct PartnerLinkSheet: View {
    let made: (UUID) async -> Void
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var handle = ""
    @State private var email = ""
    @State private var busy = false
    @State private var err: String? = nil
    var body: some View {
        NavigationStack {
            Form {
                Section { TextField("Brand name", text: $name).textContentType(.organizationName) }
                Section {
                    TextField("Instagram handle (optional)", text: $handle).autocorrectionDisabled()
                    #if !os(macOS)
                        .textInputAutocapitalization(.never)
                    #endif
                    TextField("Their email (optional)", text: $email).textContentType(.emailAddress).autocorrectionDisabled()
                    #if !os(macOS)
                        .keyboardType(.emailAddress).textInputAutocapitalization(.never)
                    #endif
                } footer: { Text("Anyone with the link can add files for this brand, so send it only to them.".kept) }
                if let err { Section { Text(err.kept).foregroundStyle(Brand.red) } }
            }
            .navigationTitle("New link")
            #if !os(macOS)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button(busy ? "Making…" : "Make link") { Task { await save() } }.disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty) }
            }
        }
    }
    private struct X: Encodable { let partner_name: String; let partner_handle: String; let contact_email: String }
    private struct Save: Encodable { let p: String; let x: X }
    private struct Out: Decodable { let id: UUID; let key: UUID }
    private func save() async {
        guard let p = store.programId else { return }
        busy = true; defer { busy = false }
        do {
            let r: Out = try await supabase.rpc("collabist_partner_media_link_save", params: Save(p: p.uuidString.lowercased(), x: X(partner_name: name, partner_handle: handle, contact_email: email))).execute().value
            await made(r.key); dismiss()
        } catch { err = PartnerMedia.words(error, "That didn't save. Try again in a minute.") }
    }
}
