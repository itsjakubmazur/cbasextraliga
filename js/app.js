const App = {
    aktualni_soutez: 'extraliga',
    vybrana_kola: new Set(),
    aktualni_pohled: 'zakladni',
    aktualni_rocnik: null,          // null = current season, string = historical
    aktualni_historicky_pohled: 'extraliga',  // 'extraliga' | 'liga' | 'baraze'
    aktualni_tymy_soutez: 'extraliga',

    async init() {
        const success = await Data.nacist();
        if (success) {
            this._buildRocnikSelector();
            this._navigovatZeHash(window.location.hash.replace('#', ''));
        }
        // animace přepínání až po prvním vykreslení - při načtení stránky ne
        this._pripraveno = true;

        if (localStorage.getItem('darkMode') === 'true') {
            document.body.classList.add('dark-mode');
            const icon = document.getElementById('darkModeIcon');
            const text = document.getElementById('darkModeText');
            if (icon) icon.innerHTML = Icons.sun();
            if (text) text.textContent = 'Light Mode';
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal').forEach(modal => {
                    if (modal.style.display === 'block') modal.style.display = 'none';
                });
            }
        });

        window.addEventListener('hashchange', () => {
            this._navigovatZeHash(window.location.hash.replace('#', ''));
        });
    },

    // Parse hash and navigate:
    //   "2024-25/extraliga"  → historical season, extraliga view
    //   "extraliga/playoff"  → current season, extraliga, playoff tab
    //   "extraliga"          → current season, extraliga
    _navigovatZeHash(hash) {
        const validSouteze = ['extraliga', 'prvni-liga-vychod', 'prvni-liga-zapad'];
        const validHistPohled = ['extraliga', 'liga', 'baraze'];
        const validPohledy = ['zakladni', 'playoff', 'baraze'];

        if (hash.includes('/')) {
            const lastSlash = hash.lastIndexOf('/');
            const cast1 = hash.substring(0, lastSlash);
            const cast2 = hash.substring(lastSlash + 1);
            const historicke = Data.getHistorickeRocniky();

            if (historicke.includes(cast1) && validHistPohled.includes(cast2)) {
                // Historical season
                this.aktualni_rocnik = cast1;
                this.aktualni_historicky_pohled = cast2;
                Data.aktivovatRocnik(cast1);
                this._updateRocnikButtons();
                if (this._maZakladniCast()) {
                    this._prepnoutPlnyHistorickyMode();
                } else {
                    this._prepnoutHistorickyMode();
                }
                return;
            }

            if (validSouteze.includes(cast1) && validPohledy.includes(cast2)) {
                // Current season with specific view tab (e.g. extraliga/playoff)
                if (this.jeHistoricky()) {
                    this.aktualni_rocnik = null;
                    Data.aktivovatRocnik(null);
                    this._updateRocnikButtons();
                }
                this.zmenitSoutez(cast1);
                this.prepnoutPohled(cast2);
                return;
            }
        }

        // Soupisky
        if (hash === 'soupisky') {
            if (this.jeHistoricky()) {
                this.aktualni_rocnik = null;
                Data.aktivovatRocnik(null);
                this._updateRocnikButtons();
                this._prepnoutAktualniMode();
            }
            this.zmenitSoutez(this.aktualni_soutez || 'extraliga');
            this.zobrazitTymy();
            return;
        }

        // Plain current-season hash or fallback
        if (this.jeHistoricky()) {
            this.aktualni_rocnik = null;
            Data.aktivovatRocnik(null);
            this._updateRocnikButtons();
            this._prepnoutAktualniMode();
        }
        const soutez = validSouteze.includes(hash) ? hash : 'extraliga';
        if (!this.jeHistoricky()) this.zmenitSoutez(soutez);
    },

    _buildRocnikSelector() {
        const historicke = Data.getHistorickeRocniky();
        if (historicke.length === 0) return;

        const selector = document.getElementById('rocnikSelector');
        const buttons = document.getElementById('rocnikButtons');
        if (!selector || !buttons) return;

        selector.style.display = 'block';

        const makeBtn = (label, rocnik) => {
            const btn = document.createElement('button');
            btn.className = 'rocnik-btn';
            btn.dataset.rocnik = rocnik || 'current';
            btn.textContent = label;
            btn.onclick = () => this.zmenitRocnik(rocnik || null);
            return btn;
        };

        // Format "2024-25" → "2024/25"
        const label = r => r.replace('-', '/');

        buttons.appendChild(makeBtn('Aktuální', null));
        const nejnovejsi = historicke.slice(0, this.ROCNIKY_VIDITELNE);
        const starsi = historicke.slice(this.ROCNIKY_VIDITELNE);
        nejnovejsi.forEach(r => buttons.appendChild(makeBtn(label(r), r)));

        // Starší ročníky schované pod rozbalovacím řádkem, po rozbalení
        // v kompaktní mřížce, aby seznam od roku 2001 nezabral celý sidebar.
        if (starsi.length) {
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'rocnik-toggle';
            toggle.id = 'rocnikToggle';
            toggle.setAttribute('aria-expanded', 'false');
            toggle.setAttribute('aria-controls', 'rocnikStarsi');
            toggle.innerHTML =
                '<span class="rocnik-toggle-label">Starší ročníky</span>' +
                '<span class="rocnik-toggle-count">' + starsi.length + '</span>' +
                '<svg class="rocnik-toggle-chevron" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
            toggle.onclick = () => this._rozbalitStarsiRocniky(toggle.getAttribute('aria-expanded') !== 'true');
            buttons.appendChild(toggle);

            const grid = document.createElement('div');
            grid.className = 'rocnik-starsi';
            grid.id = 'rocnikStarsi';
            grid.hidden = true;
            starsi.forEach(r => grid.appendChild(makeBtn(label(r), r)));
            buttons.appendChild(grid);
        }

        this._updateRocnikButtons();
    },

    ROCNIKY_VIDITELNE: 5,

    _rozbalitStarsiRocniky(rozbalit) {
        const toggle = document.getElementById('rocnikToggle');
        const grid = document.getElementById('rocnikStarsi');
        if (!toggle || !grid) return;
        toggle.setAttribute('aria-expanded', rozbalit ? 'true' : 'false');
        grid.hidden = !rozbalit;
    },

    _updateRocnikButtons() {
        const activeKey = this.aktualni_rocnik || 'current';
        document.querySelectorAll('.rocnik-btn').forEach(btn => {
            const isActive = btn.dataset.rocnik === activeKey;
            btn.classList.toggle('rocnik-btn-active', isActive);
            btn.style.cssText = '';
            btn.onmouseover = null;
            btn.onmouseout = null;
        });
        // Vybraný starší ročník (třeba z odkazu na stránce Vítězové) nesmí
        // zůstat schovaný ve sbalené části.
        const grid = document.getElementById('rocnikStarsi');
        if (grid && grid.querySelector('.rocnik-btn-active')) this._rozbalitStarsiRocniky(true);
    },

    jeHistoricky() {
        return !!this.aktualni_rocnik;
    },

    _maZakladniCast() {
        return (Data.zapasy['extraliga'] || []).some(z => !Statistics.isPlayoffKolo(z.kolo));
    },

    zmenitRocnik(rocnik) {
        this.aktualni_rocnik = rocnik;
        Data.aktivovatRocnik(rocnik);
        this._updateRocnikButtons();

        if (this.jeHistoricky()) {
            if (this._maZakladniCast()) {
                this._prepnoutPlnyHistorickyMode();
            } else {
                this._prepnoutHistorickyMode();
            }
        } else {
            this._prepnoutAktualniMode();
        }
    },

    _aktualizovatHash() {
        if (this.jeHistoricky()) {
            const newHash = this.aktualni_rocnik + '/' + this.aktualni_historicky_pohled;
            if (window.location.hash.replace('#', '') !== newHash) {
                history.replaceState(null, '', '#' + newHash);
            }
        }
    },

    _prepnoutHistorickyMode() {
        const tymyView = document.getElementById('tymyViewContainer');
        if (tymyView) tymyView.style.display = 'none';
        document.getElementById('nav-tymy')?.classList.remove('active');
        document.getElementById('bnav-tymy')?.classList.remove('active');
        const hero = document.getElementById('heroContainer');
        if (hero) hero.style.display = 'none';
        document.getElementById('soutezTabs').style.display = 'none';
        document.getElementById('historickyNav').style.display = 'flex';
        document.getElementById('rychleFiltry').style.display = 'none';
        document.getElementById('hracMesiceContainer').style.display = 'none';
        document.getElementById('tabulkaPlayoffContainer').style.display = 'none';
        document.getElementById('zapasyContainer').style.display = 'none';
        document.getElementById('statistikyContainer').style.display = 'none';
        document.getElementById('prazdnyStav').style.display = 'none';

        this.zmenitHistorickyPohled(this.aktualni_historicky_pohled);
    },

    _prepnoutAktualniMode() {
        const tymyView = document.getElementById('tymyViewContainer');
        if (tymyView) tymyView.style.display = 'none';
        document.getElementById('nav-tymy')?.classList.remove('active');
        document.getElementById('bnav-tymy')?.classList.remove('active');
        document.getElementById('soutezTabs').style.display = 'flex';
        document.getElementById('historickyNav').style.display = 'none';
        document.getElementById('historickyContainer').style.display = 'none';
        document.getElementById('historickyStatContainer').style.display = 'none';

        this.aktualni_pohled = 'zakladni';
        this.zmenitSoutez(this.aktualni_soutez);
    },

    _prepnoutPlnyHistorickyMode() {
        document.getElementById('soutezTabs').style.display = 'flex';
        document.getElementById('historickyNav').style.display = 'none';
        document.getElementById('historickyContainer').style.display = 'none';
        document.getElementById('historickyStatContainer').style.display = 'none';
        this.zmenitSoutez('extraliga');
    },

    zmenitHistorickyPohled(pohled) {
        this.aktualni_historicky_pohled = pohled;
        this._aktualizovatHash();

        // Update nav buttons
        ['extraliga', 'liga', 'baraze'].forEach(p => {
            const btn = document.getElementById('hNav-' + p);
            if (!btn) return;
            btn.className = 'soutez-tab sidebar-nav-item' + (p === pohled ? ' active' : '');
        });

        const container = document.getElementById('historickyContainer');
        const nadpis = document.getElementById('historickyNadpis');
        const pavoucek = document.getElementById('historickyPavoucek');
        const statContainer = document.getElementById('historickyStatContainer');

        if (!container || !pavoucek) return;

        container.style.display = 'block';

        if (pohled === 'baraze') {
            nadpis.textContent = 'Baráž – ' + (this.aktualni_rocnik || '').replace('-', '/');
            pavoucek.innerHTML = Playoff.renderBaraze();
            statContainer.style.display = 'none';
        } else if (pohled === 'extraliga') {
            nadpis.textContent = 'Extraliga play-off – ' + (this.aktualni_rocnik || '').replace('-', '/');
            const heroHtml = this._renderHeroHTML();
            pavoucek.innerHTML = (heroHtml ? '<div class="hist-hero-wrap">' + heroHtml + '</div>' : '') + Playoff.renderByKonfigurace('extraliga');
            Playoff.drawConnectors();
            this._renderHistorickyStatistiky('extraliga');
        } else {
            nadpis.textContent = '1. liga play-off – ' + (this.aktualni_rocnik || '').replace('-', '/');
            pavoucek.innerHTML = Playoff.renderByKonfigurace('liga');
            Playoff.drawConnectors();
            this._renderHistorickyStatistiky('liga');
        }
    },

    _renderHistorickyStatistiky(typ) {
        const statContainer = document.getElementById('historickyStatContainer');
        const statObsah = document.getElementById('historickyStatObsah');
        if (!statContainer || !statObsah) return;

        const konfig = Data.getKonfigurace(this.aktualni_rocnik);
        let zapasyProStats = [];

        if (typ === 'extraliga') {
            zapasyProStats = (Data.zapasy['extraliga'] || []).filter(z => Statistics.isPlayoffKolo(z.kolo));
        } else {
            const format = konfig.prvni_liga_playoff || 'combined-8';
            if (format === 'combined-4' || format === 'combined-8') {
                zapasyProStats = Data.zapasy['prvni-liga-playoff'] || [];
            } else {
                // Separate E/W – merge playoff rounds from both
                zapasyProStats = [
                    ...(Data.zapasy['prvni-liga-vychod'] || []).filter(z => Statistics.isPlayoffKolo(z.kolo)),
                    ...(Data.zapasy['prvni-liga-zapad'] || []).filter(z => Statistics.isPlayoffKolo(z.kolo))
                ];
            }
        }

        if (zapasyProStats.length === 0) {
            statContainer.style.display = 'none';
            return;
        }

        statContainer.style.display = 'block';
        statObsah.innerHTML = Players.renderStatistikyZapasy(zapasyProStats);
    },

    bottomNavClick(target) {
        // Update active button
        ['zakladni', 'playoff', 'vysledky', 'hrac', 'tymy'].forEach(id => {
            const btn = document.getElementById('bnav-' + id);
            if (btn) btn.classList.toggle('active', id === target);
        });

        // Dismiss teams view if active (and not navigating to it)
        const tymyView = document.getElementById('tymyViewContainer');
        if (tymyView && tymyView.style.display !== 'none' && target !== 'tymy') {
            this.zobrazitData();
        }

        if (target === 'zakladni') {
            this.prepnoutPohled('zakladni');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (target === 'playoff') {
            if (!Playoff.jeDostupne(this.aktualni_soutez)) return;
            this.prepnoutPohled('playoff');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (target === 'vysledky') {
            const el = document.getElementById('zapasyContainer');
            if (el && el.style.display !== 'none') {
                // Ensure expanded
                const obsah = document.getElementById('zapasyObsah');
                if (obsah && obsah.style.display === 'none') this.toggleSekce('zapasyObsah');
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } else if (target === 'hrac') {
            const el = document.getElementById('statistikyContainer');
            if (el && el.style.display !== 'none') {
                const obsah = document.getElementById('statistikyObsah');
                if (obsah && obsah.style.display === 'none') this.toggleSekce('statistikyObsah');
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    },

    toggleDarkMode() {
        document.body.classList.toggle('dark-mode');
        const isDark = document.body.classList.contains('dark-mode');
        localStorage.setItem('darkMode', isDark);
        const icon = document.getElementById('darkModeIcon');
        const text = document.getElementById('darkModeText');
        if (icon) icon.innerHTML = isDark ? Icons.sun() : Icons.moon();
        if (text) text.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    },

    _maPlayoffData(soutez) {
        if ((Data.zapasy[soutez] || []).some(z => Statistics.isPlayoffKolo(z.kolo))) return true;
        if ((soutez === 'prvni-liga-vychod' || soutez === 'prvni-liga-zapad') &&
            (Data.zapasy['prvni-liga-playoff'] || []).length > 0) return true;
        return false;
    },

    zmenitSoutez(soutez) {
        this.aktualni_soutez = soutez;

        if (!this.jeHistoricky() && window.location.hash.replace('#', '') !== soutez) {
            history.replaceState(null, '', '#' + soutez);
        }

        document.querySelectorAll('.soutez-tab').forEach(tab => {
            tab.classList.remove('active');
        });

        const activeTab = document.getElementById('tab-' + soutez);
        if (activeTab) {
            activeTab.classList.add('active');
        }

        document.getElementById('tabulkaSoutez').textContent = Data.soutezNazvy[soutez];

        this.vybrana_kola.clear();
        this.aktualizovatSelecty();

        this.aktualni_pohled = this._maPlayoffData(soutez) && Playoff.jeDostupne(soutez) ? 'playoff' : 'zakladni';
        this.aktualizovatPohledToggle();

        this.zobrazitData();
        if (this._pripraveno) Table.animujVstup(document.getElementById('tabulkaPlayoffContainer'));
        // podtržení až po zobrazení karty (skrytá karta nemá rozměry)
        Table.posunPodtrzeni(document.getElementById('viewToggle'));
    },

    prepnoutPohled(pohled) {
        // play-off živé sezóny až po dohrání základní části (i při odkazu #extraliga/playoff)
        if (pohled === 'playoff' && !Playoff.jeDostupne(this.aktualni_soutez)) pohled = 'zakladni';
        this.aktualni_pohled = pohled;
        this.aktualizovatPohledToggle();

        const tabulkaObsah = document.getElementById('tabulkaObsah');
        const playoffObsah = document.getElementById('playoffObsah');
        const barazeObsah = document.getElementById('barazeObsah');

        tabulkaObsah.style.display = 'none';
        playoffObsah.style.display = 'none';
        barazeObsah.style.display = 'none';

        if (pohled === 'zakladni') {
            tabulkaObsah.style.display = 'block';
            document.getElementById('tabulkaPlayoffTitle').textContent = this.podtitulTabulky();
        } else if (pohled === 'playoff') {
            playoffObsah.style.display = 'block';
            document.getElementById('tabulkaPlayoffTitle').textContent = this._nazevPlayoff();
            Playoff.render(this.aktualni_soutez);
            Playoff.drawConnectors();
        } else if (pohled === 'baraze') {
            barazeObsah.style.display = 'block';
            document.getElementById('tabulkaPlayoffTitle').textContent = 'Baráž';
            barazeObsah.innerHTML = Playoff.renderBaraze();
        }
        if (this._pripraveno) Table.animujVstup({ zakladni: tabulkaObsah, playoff: playoffObsah, baraze: barazeObsah }[pohled]);
    },

    // 1. liga 2010–2020 místo play-off hrála nadstavbu (kola NB/NS)
    _maNadstavbu(soutez) {
        return (Data.zapasy[soutez] || []).some(z => z.kolo === 'NB' || z.kolo === 'NS');
    },

    _nazevPlayoff() {
        const zapasy = Data.zapasy[this.aktualni_soutez] || [];
        if (zapasy.some(z => z.kolo === 'NB')) return 'Nadstavba';
        // jen play down bez play off (2019/20)
        const jenNS = zapasy.some(z => z.kolo === 'NS') &&
            !zapasy.some(z => Statistics.isPlayoffKolo(z.kolo) && z.kolo !== 'NS');
        if (jenNS) return ((Data.getKonfigurace(this.aktualni_rocnik).nadstavba || {}).NS || {}).nazev || 'Nadstavba';
        return 'Play-off';
    },

    aktualizovatPohledToggle() {
        const btnZakladni = document.getElementById('viewToggleZakladni');
        const btnPlayoff = document.getElementById('viewTogglePlayoff');
        const btnBaraze = document.getElementById('viewToggleBaraze');
        if (!btnZakladni || !btnPlayoff) return;
        btnPlayoff.textContent = this._nazevPlayoff();
        const playoffDostupne = Playoff.jeDostupne(this.aktualni_soutez);
        btnPlayoff.style.display = playoffDostupne ? '' : 'none';

        btnZakladni.classList.toggle('active', this.aktualni_pohled === 'zakladni');
        btnPlayoff.classList.toggle('active', this.aktualni_pohled === 'playoff');
        if (btnBaraze) btnBaraze.classList.toggle('active', this.aktualni_pohled === 'baraze');
        Table.posunPodtrzeni(document.getElementById('viewToggle'));

        // Keep bottom nav in sync with the active view
        const bnavZakladni = document.getElementById('bnav-zakladni');
        const bnavPlayoff  = document.getElementById('bnav-playoff');
        if (bnavZakladni) bnavZakladni.classList.toggle('active', this.aktualni_pohled !== 'playoff');
        if (bnavPlayoff) {
            bnavPlayoff.classList.toggle('active', this.aktualni_pohled === 'playoff');
            bnavPlayoff.style.display = playoffDostupne ? '' : 'none';
        }
    },

    toggleSekce(id) {
        const obsah = document.getElementById(id);
        const toggle = document.getElementById(id.replace('Obsah', 'Toggle'));

        if (obsah.style.display === 'none') {
            obsah.style.display = 'block';
            if (toggle) toggle.textContent = '▼';
        } else {
            obsah.style.display = 'none';
            if (toggle) toggle.textContent = '▶';
        }
    },

    aktualizovatSelecty() {
        const filtrTym = document.getElementById('filtrTym');
        if (filtrTym) {
            const currentFiltr = filtrTym.value;
            filtrTym.innerHTML = '<option value="">Všechny týmy</option>' +
                Data.tymy[this.aktualni_soutez].map(t =>
                    '<option value="' + Statistics.escapeAttr(t) + '">' + Statistics.escapeHtml(t) + '</option>'
                ).join('');
            if (Data.tymy[this.aktualni_soutez].includes(currentFiltr)) {
                filtrTym.value = currentFiltr;
            }
        }
    },

    aktualizovatKolaCheckboxy() {
        Filters.renderKolaCheckboxy(this.aktualni_soutez, this.vybrana_kola);
    },

    // "Stav po 6. kole, 4. 1. 2026" pod nadpisem tabulky
    podtitulTabulky() {
        const zapasy = (Data.zapasy[this.aktualni_soutez] || []).filter(z => !Statistics.isPlayoffKolo(z.kolo));
        const kola = zapasy.map(z => parseInt(z.kolo)).filter(k => !isNaN(k));
        if (kola.length === 0) return 'Sezóna právě začíná';
        const datum = zapasy.map(z => z.datum).filter(Boolean).sort().pop();
        const [y, m, d] = (datum || '').split('-').map(Number);
        return 'Stav po ' + Math.max(...kola) + '. kole' + (d ? ', ' + d + '. ' + m + '. ' + y : '');
    },

    zobrazitData() {
        const tymyView = document.getElementById('tymyViewContainer');
        if (tymyView) tymyView.style.display = 'none';
        document.getElementById('nav-tymy')?.classList.remove('active');
        const hasData = Data.zapasy[this.aktualni_soutez] && Data.zapasy[this.aktualni_soutez].length > 0;

        if (!hasData) {
            ['zapasyContainer', 'statistikyContainer', 'tabulkaPlayoffContainer', 'hracMesiceContainer', 'rychleFiltry'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
            document.getElementById('prazdnyStav').style.display = 'block';

            // Zacatek zive sezony: zapasy jeste nejsou, ale tymy ano - ukazat
            // aspon tabulku s nulami (Statistics.vypocitejTabulku je doplni).
            const tymy = Data.tymy[this.aktualni_soutez] || [];
            if (!this.aktualni_rocnik && tymy.length > 0) {
                document.getElementById('tabulkaPlayoffContainer').style.display = 'block';
                document.getElementById('tabulkaObsah').style.display = 'block';
                document.getElementById('playoffObsah').style.display = 'none';
                document.getElementById('barazeObsah').style.display = 'none';
                document.getElementById('tabulkaPlayoffTitle').textContent = this.podtitulTabulky();
                Table.render(this.aktualni_soutez, { naDetail: (tym) => Modals.zobrazitDetailTymu(tym) });
                const popis = document.querySelector('#prazdnyStav p');
                if (popis) popis.textContent = 'Sezóna právě začíná – výsledky se objeví po prvních schválených utkáních.';
            }
            return;
        }

        ['zapasyContainer', 'statistikyContainer', 'tabulkaPlayoffContainer', 'hracMesiceContainer', 'rychleFiltry'].forEach(id =>
            document.getElementById(id).style.display = 'block'
        );
        document.getElementById('prazdnyStav').style.display = 'none';

        // Show/hide Baráž button based on data
        const hasBaraze = (Data.zapasy['baraze'] || []).length > 0;
        const btnBaraze = document.getElementById('viewToggleBaraze');
        if (btnBaraze) btnBaraze.style.display = hasBaraze ? '' : 'none';

        this.aktualizovatKolaCheckboxy();
        this.aktualizovatSelecty();

        this._renderHero();
        Filters.render(this.aktualni_soutez, this.vybrana_kola);
        Players.renderTop3(this.aktualni_soutez, this.vybrana_kola);
        Table.render(this.aktualni_soutez, { naDetail: (tym) => Modals.zobrazitDetailTymu(tym) });

        if (this.aktualni_pohled === 'playoff') {
            document.getElementById('tabulkaObsah').style.display = 'none';
            document.getElementById('playoffObsah').style.display = 'block';
            document.getElementById('barazeObsah').style.display = 'none';
            document.getElementById('tabulkaPlayoffTitle').textContent = this._nazevPlayoff();
            Playoff.render(this.aktualni_soutez);
            Playoff.drawConnectors();
        } else if (this.aktualni_pohled === 'baraze') {
            document.getElementById('tabulkaObsah').style.display = 'none';
            document.getElementById('playoffObsah').style.display = 'none';
            document.getElementById('barazeObsah').style.display = 'block';
            document.getElementById('tabulkaPlayoffTitle').textContent = 'Baráž';
            document.getElementById('barazeObsah').innerHTML = Playoff.renderBaraze();
        } else {
            document.getElementById('tabulkaObsah').style.display = 'block';
            document.getElementById('playoffObsah').style.display = 'none';
            document.getElementById('barazeObsah').style.display = 'none';
            document.getElementById('tabulkaPlayoffTitle').textContent = this.podtitulTabulky();
        }

        Matches.render(this.aktualni_soutez);
        Players.renderStatistiky(this.aktualni_soutez, this.vybrana_kola);
    },

    zobrazitTymy() {
        ['heroContainer', 'rychleFiltry', 'hracMesiceContainer', 'tabulkaPlayoffContainer',
         'zapasyContainer', 'statistikyContainer', 'prazdnyStav',
         'historickyContainer', 'historickyStatContainer'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        document.getElementById('tymyViewContainer').style.display = 'block';
        document.getElementById('nav-tymy')?.classList.add('active');
        ['zakladni', 'playoff', 'vysledky', 'hrac'].forEach(id => {
            document.getElementById('bnav-' + id)?.classList.remove('active');
        });
        document.getElementById('bnav-tymy')?.classList.add('active');
        this.aktualni_tymy_soutez = this.aktualni_soutez;
        this.tymyZmenitSoutez(this.aktualni_tymy_soutez);
    },

    tymyZmenitSoutez(soutez) {
        this.aktualni_tymy_soutez = soutez;
        this._renderTymyGrid();
    },

    _renderTymyGrid() {
        const soutez = this.aktualni_tymy_soutez;
        const tabulkaData = Statistics.vypocitejTabulku(soutez);
        const tymy = Statistics.seraditTymyPodleTabulky(tabulkaData);
        const soutezLabels = { 'extraliga': 'Extraliga', 'prvni-liga-vychod': '1. liga – Východ', 'prvni-liga-zapad': '1. liga – Západ' };
        const nadpis = document.getElementById('tymyViewNadpis');
        if (nadpis) nadpis.innerHTML = '<span>Soupisky<span class="app-card-sub" style="display:block">' + (soutezLabels[soutez] || '') + '</span></span>';
        if (tymy.length === 0) {
            document.getElementById('tymyViewGrid').innerHTML = '<div style="padding:32px;text-align:center;color:var(--text2);font-size:0.85rem;">Pro tuto soutěž nejsou data.</div>';
            return;
        }
        const soupisky = Data.soupisky[soutez] || {};
        document.getElementById('tymyViewGrid').innerHTML = '<ul class="team-list">' + tymy.map((tym, idx) => {
            const t = tabulkaData[tym] || {};
            const pocet = (soupisky[tym] || []).length;
            const meta = [
                pocet ? pocet + ' ' + (pocet >= 5 ? 'hráčů' : pocet > 1 ? 'hráči' : 'hráč') + ' na soupisce' : '',
                t.utkani ? t.vyhry + ' výher, ' + t.prohry + ' proher' : ''
            ].filter(Boolean).join(', ');
            return '<li><button type="button" class="team-list-row" onclick="App.zobrazitRoster(\'' + Statistics.escapeAttr(tym) + '\')">' +
                '<span class="team-list-pos">' + (idx + 1) + '.</span>' + Table.logoHtml(tym) +
                '<span class="team-list-name">' + Statistics.escapeHtml(Statistics.nazev(tym)) + (meta ? '<span class="team-list-meta">' + meta + '</span>' : '') + '</span>' +
                '<span class="team-list-arrow" aria-hidden="true">' + Icons.chevronRight() + '</span>' +
                '</button></li>';
        }).join('') + '</ul>';
    },

    zobrazitRoster(tym) {
        const soutez = this.aktualni_tymy_soutez;
        let zapasyTymu = [];
        if (soutez.includes('prvni-liga')) {
            const all = [...(Data.zapasy[soutez] || []), ...(Data.zapasy['prvni-liga-playoff'] || [])];
            zapasyTymu = all.filter(z => z.tymDomaci === tym || z.tymHoste === tym);
        } else {
            zapasyTymu = (Data.zapasy[soutez] || []).filter(z => z.tymDomaci === tym || z.tymHoste === tym);
        }

        const hraci = {};
        zapasyTymu.forEach(z => {
            if (Statistics.isNeodehrano(z)) return;
            if (Statistics.isSkrec(z)) return; // skreč se hráčům nepočítá
            const jeDom = z.tymDomaci === tym;
            const hraciT = jeDom ? Statistics.getHraciFromTeam(z.domaci) : Statistics.getHraciFromTeam(z.hoste);
            hraciT.forEach(h => {
                if (!hraci[h]) hraci[h] = { zapasy: 0, vyhry: 0, prohry: 0 };
                hraci[h].zapasy++;
                const v = Statistics.parseVysledek(z.vysledek);
                const vyhr = jeDom ? (v.domaci > v.hoste) : (v.hoste > v.domaci);
                if (vyhr) hraci[h].vyhry++; else hraci[h].prohry++;
            });
        });

        // Svazova soupiska (Data.soupisky, plni ji auto-sync): ukazat i hrace,
        // kteri jeste nenastoupili, rozdelene na muze / zeny / nahradniky.
        // Kdo hral a na soupisce neni, je v samostatne skupine na konci.
        const soupiska = (Data.soupisky[soutez] && Data.soupisky[soutez][tym]) || [];
        const naSoupisce = new Set(soupiska.map(s => s.jmeno));
        const skupiny = [
            ['Muži', soupiska.filter(s => !s.nahradnik && s.pohlavi !== 'Z')],
            ['Ženy', soupiska.filter(s => !s.nahradnik && s.pohlavi === 'Z')],
            ['Náhradníci', soupiska.filter(s => s.nahradnik)],
        ].map(([nazev, list]) => [nazev, list.map(s => s.jmeno)]);
        const mimo = Object.keys(hraci).filter(h => !naSoupisce.has(h))
            .sort((a, b) => hraci[b].vyhry - hraci[a].vyhry || hraci[b].zapasy - hraci[a].zapasy);
        if (mimo.length) skupiny.push([soupiska.length ? 'Mimo soupisku' : 'Hráči', mimo]);

        const radek = (h) => {
            const st = hraci[h] || { zapasy: 0, vyhry: 0, prohry: 0 };
            const hral = st.zapasy > 0;
            const s = soupiska.find(x => x.jmeno === h);
            const safeH = Statistics.escapeAttr(h);
            return '<tr class="stats-row' + (hral ? '' : ' roster-row-inactive') + '"' + (hral ? ' onclick="Modals.zobrazitDetailHrace(\'' + safeH + '\')" style="cursor:pointer"' : '') + '>' +
                '<td class="stats-cell stats-pos">' + (s && s.poradi ? s.poradi + '.' : '') + '</td>' +
                '<td class="stats-cell stats-name">' + Statistics.escapeHtml(h) + '</td>' +
                '<td class="stats-cell stats-num">' + st.zapasy + '</td>' +
                '<td class="stats-cell stats-num stats-win">' + st.vyhry + '</td>' +
                '<td class="stats-cell stats-num stats-loss">' + st.prohry + '</td>' +
                '<td class="stats-cell lt-metric">' + (hral ? ((st.vyhry / st.zapasy) * 100).toFixed(0) + ' %' : '–') + '</td>' +
                '</tr>';
        };
        const telo = skupiny.filter(([, list]) => list.length).map(([nazev, list]) =>
            '<tr class="roster-group"><td colspan="5">' + nazev + '</td><td class="lt-metric"></td></tr>' + list.map(radek).join('')
        ).join('');
        const cardsHtml = '<table class="standings-table roster-table"><thead><tr class="standings-thead">' +
            '<th class="th-pos" title="Pořadí na soupisce">#</th><th class="th-name">Hráč</th>' +
            '<th class="th-num" title="Zápasy">Z</th><th class="th-num" title="Výhry">V</th><th class="th-num" title="Prohry">P</th>' +
            '<th class="th-num lt-metric">Úspěšnost</th></tr></thead><tbody>' + telo + '</tbody></table>';

        const nadpis = document.getElementById('tymyViewNadpis');
        if (nadpis) nadpis.innerHTML =
            '<button onclick="App._renderTymyGrid()" class="roster-back-btn" title="Zpět na týmy">' + Icons.chevronRight() + '</button>' +
            Statistics.escapeHtml(Statistics.nazev(tym));

        document.getElementById('tymyViewGrid').innerHTML = '<div class="overflow-x-auto">' + cardsHtml + '</div>';
    },

    nahratFotku(hrac, cardIdx) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                localStorage.setItem('photo_' + hrac, ev.target.result);
                const el = document.getElementById('rphoto-' + cardIdx);
                if (el) {
                    el.style.backgroundImage = 'url(' + ev.target.result + ')';
                    el.style.backgroundSize = 'cover';
                    el.style.backgroundPosition = 'center top';
                    el.textContent = '';
                }
            };
            reader.readAsDataURL(file);
        };
        input.click();
    },

    _renderHeroHTML() {
        const zapasy = Data.zapasy['extraliga'] || [];
        const kNorm = k => (k || '').replace(/\.$/, '').trim().toUpperCase();

        const seriesWins = (kolo) => {
            const wins = {}, k = kNorm(kolo);
            zapasy.filter(z => kNorm(z.kolo) === k).forEach(z => {
                const v = Statistics.parseVysledek(z.vysledek);
                if (v.domaci > v.hoste) wins[z.tymDomaci] = (wins[z.tymDomaci] || 0) + 1;
                else if (v.hoste > v.domaci) wins[z.tymHoste] = (wins[z.tymHoste] || 0) + 1;
            });
            return wins;
        };
        const seriesTeams = (kolo) => {
            const t = new Set(), k = kNorm(kolo);
            zapasy.filter(z => kNorm(z.kolo) === k).forEach(z => { t.add(z.tymDomaci); t.add(z.tymHoste); });
            return t;
        };

        const finalTeams = seriesTeams('F');
        const konfig = Data.getKonfigurace(this.aktualni_rocnik) || {};
        if (finalTeams.size === 0 && konfig.extraliga_playoff === 'none' && zapasy.length) {
            // bez play-off: konečné pořadí = tabulka
            const tab = Statistics.vypocitejTabulku('extraliga');
            const tymy = Statistics.seraditTymyPodleTabulky(tab, 'extraliga').map(t => t.nazev || t);
            return this._heroKarta(tymy.slice(0, 4).map((t, i) => [i + 1, t]));
        }
        if (finalTeams.size === 0) return null;

        // Vítěze série bere z pavouka (Playoff), který umí i remízu 4:4
        // rozhodnutou sety (serie.priRemizeSety, ročníky do 2014/15).
        const serie = (typeof Playoff !== 'undefined' && Playoff.getPlayoffResults)
            ? Object.values(Playoff.getPlayoffResults('extraliga') || {}) : [];
        const vitezSerie = (kola) => serie.find(r => kola.includes(kNorm(r.kolo)) && r.vitez) || null;

        const finalWins = seriesWins('F');
        const fSerie = vitezSerie(['F']);
        const vitez = fSerie ? fSerie.vitez : Object.entries(finalWins).sort((a, b) => b[1] - a[1])[0]?.[0];
        if (!vitez) return null;

        const druhy = [...finalTeams].find(t => t !== vitez) || null;
        const sezóna = this.aktualni_rocnik || Data.rocnik || '';

        // SF losers = SF participants who aren't in the final
        const sfTeams = seriesTeams('SF');
        const sfLosers = [...sfTeams].filter(t => t !== vitez && t !== druhy);

        // 3rd place match (kolo 3M or P3)
        const p3Teams = new Set([...seriesTeams('3M'), ...seriesTeams('P3')]);
        const p3Wins = { ...seriesWins('3M'), ...seriesWins('P3') };
        let treti = null, ctvrty = null;
        if (p3Teams.size > 0) {
            const p3Serie = vitezSerie(['3M', 'P3']);
            const p3Sorted = Object.entries(p3Wins).sort((a, b) => b[1] - a[1]);
            treti = p3Serie ? p3Serie.vitez : (p3Sorted[0]?.[0] || [...p3Teams][0]);
            ctvrty = [...p3Teams].find(t => t !== treti) || null;
        }

        const poradi = [[1, vitez]];
        if (druhy) poradi.push([2, druhy]);
        if (treti) {
            poradi.push([3, treti]);
            if (ctvrty) poradi.push([4, ctvrty]);
        } else {
            sfLosers.slice(0, 2).forEach(t => poradi.push(['3.–4', t]));
        }
        return this._heroKarta(poradi);
    },

    _heroKarta(poradi) {
        const sezóna = this.aktualni_rocnik || Data.rocnik || '';
        const radky = poradi.map(([pos, tym], i) =>
            '<li class="hero-row' + (i === 0 ? ' hero-row-champion' : '') + '" onclick="Modals.zobrazitDetailTymu(\'' + Statistics.escapeAttr(tym) + '\')">' +
            '<span class="hero-pos">' + pos + '.</span>' + Table.logoHtml(tym) +
            '<span class="hero-name">' + Statistics.escapeHtml(Statistics.nazev(tym)) + (i === 0 ? '<span class="hero-label">Mistr extraligy ' + Statistics.escapeHtml(sezóna) + '</span>' : '') + '</span>' +
            (i === 0 ? '<span class="hero-trophy" aria-hidden="true">' + Icons.trophy() + '</span>' : '') +
            '</li>'
        ).join('');

        return '<div class="hero-card">' +
            '<div class="app-card-header"><div><h2 class="app-card-title">Konečné pořadí</h2>' +
            '<div class="app-card-sub">Extraliga ' + Statistics.escapeHtml(sezóna) + '</div></div></div>' +
            '<ol class="hero-list">' + radky + '</ol>' +
            '</div>';
    },

    _renderHero() {
        const container = document.getElementById('heroContainer');
        if (!container) return;
        if (this.aktualni_soutez !== 'extraliga') { container.style.display = 'none'; return; }
        const html = this._renderHeroHTML();
        if (!html) { container.style.display = 'none'; return; }
        container.innerHTML = html;
        container.style.display = 'block';
    }
};

App.init();
