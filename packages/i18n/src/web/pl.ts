/* Polish copy that exists only on the site: page meta, the skip link, the
   invitation to install the app, the profile page's own words (the account
   block itself is shared), the photo gallery. Merged with the shared set
   into the site's "translation" namespace. */
export const webPl = {
  meta: {
    homeTitle: 'Chatynkowo | Elfy łączą miejsca i pokolenia',
    homeDescription:
      'Baśniowa gra terenowa w Jurze Krakowsko-Częstochowskiej. Odszukuj ukryte Chatynki — domy prawdziwych Elfów — zdobywaj pieczęcie i otwieraj ich opowieści. Aplikacja już w Google Play i App Store.',
    rankingTitle: 'Ranking Zdobywców | Chatynkowo',
    rankingDescription:
      'Ranking Zdobywców Chatynkowa: zobacz, kto odkrył najwięcej baśniowych Chatynek i kto zebrał komplet najszybciej.',
    profileTitle: 'Profil Zdobywcy | Chatynkowo',
    profileDescription:
      'Twoje konto w Chatynkowie: zaloguj się, aby zapisać odkrycia, odzyskać Kronikę na każdym urządzeniu i zająć miejsce w Rankingu Zdobywców.',
    deleteAccountTitle: 'Usuń konto | Chatynkowo',
    deleteAccountDescription:
      'Usuń swoje konto w Chatynkowie wraz z profilem, pseudonimem, zdjęciem i odkryciami zapisanymi w koncie. Operacja jest nieodwracalna.',
    diagnosticsTitle: 'Zgłoś błąd | Chatynkowo',
    diagnosticsDescription:
      'Coś na stronie Chatynkowa nie działa? Przygotuj raport diagnostyczny w swojej przeglądarce i wyślij go nam razem z opisem kłopotu.',
  },
  common: {
    skipToContent: 'Przejdź do treści',
    /* The accessible name of a link that opens a new tab: its visible
       label, then the notice. */
    opensInNewTab: '{{label}} (otwiera się w nowej karcie)',
    /* The footer's list: the legal texts, then the pages no menu leads to. */
    footerLinksAria: 'Dokumenty i pomoc',
  },
  /* The invitation to install the app: what the app adds to the site's
     game, and the stores it is published in, Google Play and the App Store. */
  app: {
    /* The ribbon under the header: the first thing a visitor sees. */
    ribbonAria: 'Aplikacja Chatynkowo jest dostępna',
    ribbonTitle: 'Aplikacja Chatynkowo',
    /* The line for a computer, which installs from neither store. A phone
       or tablet reads the line of its own store, further down. */
    ribbonText: 'Już dostępna w Google Play i App Store',
    ribbonMore: 'Co potrafi?',
    ribbonDownload: 'Pobierz',
    sectionAria: 'Aplikacja Chatynkowo',
    eyebrow: 'Nowość',
    title: 'Chatynkowo masz teraz w kieszeni',
    lead:
      'Aplikacja Chatynkowo jest już w Google Play i App Store. Zabierz ją na szlak: wpisz kod z tabliczek, nawiguj do najbliższej Chatynki i ciesz się przygodą także tam, gdzie nie ma zasięgu.',
    /* The accessible name of a button to a store. It opens with the words
       the button shows ("Pobierz", "Google Play", "Pobierz z Google Play"),
       so a person speaking to the browser can say what they read; the
       second form adds the store where those words do not name it. */
    storeLinkAria: '{{label}}: aplikacja Chatynkowo (otwiera się w nowej karcie)',
    storeLinkAriaIn: '{{label}}: aplikacja Chatynkowo, {{store}} (otwiera się w nowej karcie)',
    /* One store's words, under the store's id (STORE_LINKS in
       @chatynkowo/core): the ribbon's line on a device that installs from
       it and its button in the section. */
    googlePlay: {
      ribbonText: 'Już dostępna w Google Play',
      download: 'Pobierz z Google Play',
    },
    appStore: {
      ribbonText: 'Już dostępna w App Store',
      download: 'Pobierz z App Store',
    },
    /* Competition stands for the ranking today and for whatever the app
       grows into later, so the title names the idea, not the feature. */
    perk1Title: 'Rywalizuj z innymi',
    perk1Body: 'Ranking Zdobywców masz pod ręką: sprawdź, kto odkrył najwięcej Chatynek, i zajmij w nim swoje miejsce.',
    perk2Title: 'Mapa bez zasięgu',
    perk2Body: 'Po pierwszym uruchomieniu Chatynki zostają w telefonie. Kody sprawdzamy także offline.',
    perk3Title: 'Trop do najbliższej Chatynki',
    perk3Body: 'Kompas wyprawy pokazuje, w którą stronę i jak daleko do najbliższego Elfa.',
    perk4Title: 'Jedna Kronika wszędzie',
    perk4Body: 'Zaloguj się tym samym kontem, a odkrycia ze strony i z aplikacji spotkają się w jednej Kronice.',
  },
  profilePage: {
    eyebrow: 'Profil zdobywcy',
    title: 'Twoje konto',
    lede: 'Konto zbiera odkrycia z każdego Twojego urządzenia i przeglądarki, oddaje Kronikę na każdym z nich i prowadzi do Twojego miejsca w Rankingu Zdobywców.',
    loadFailed: 'Nie udało się wczytać profilu. Odśwież stronę i spróbuj ponownie.',
    entryTitle: 'Twój wpis w rankingu',
    publicNote: 'Te dane zobaczą pozostali tropiciele.',
    save: 'Zapisz zmiany',
    /* The dialog for an account still under the default nickname. */
    nameTitle: 'Jak mamy Cię nazywać?',
    nameLead: 'Konto nie przekazało nam Twojego imienia. Wpisz pseudonim, pod którym zobaczą Cię pozostali tropiciele w rankingu.',
    nameLater: 'Później',
    /* Deleting an account that signs in with Apple goes through Apple. */
    deleteAppleNote: 'Konto logujesz przez Apple, więc usunięcie potwierdzisz jeszcze w Apple. Na chwilę przejdziesz na stronę Apple i wrócisz tutaj.',
    deleteAppleFailed: 'Nie udało się potwierdzić usunięcia w Apple, więc konto zostaje. Zaloguj się kontem, które chcesz usunąć, i spróbuj ponownie.',
    deleting: 'Usuwamy konto…',
    /* The way to the diagnostics page, with or without an account. */
    report: 'Zgłoś błąd',
    reportLead: 'Coś nie działa tak, jak powinno? Przygotuj raport z tej przeglądarki i wyślij go nam, a sprawdzimy, co się stało.',
  },
  /* The diagnostics page (diagnostics.html), reached from the profile: how
     to report a problem, the report to send along, what it holds and what
     it leaves out. */
  diagnosticsPage: {
    eyebrow: 'Pomoc',
    title: 'Zgłoś błąd',
    lede: 'Jeśli coś na stronie nie działa tak, jak powinno, przygotuj tutaj raport diagnostyczny i wyślij go nam razem z opisem kłopotu. Dzięki niemu szybciej znajdziemy przyczynę.',
    howTitle: 'Jak zgłosić błąd',
    howReport: 'Pobierz raport albo skopiuj go.',
    howWrite: 'Napisz do nas na adres {{email}} i opisz, co się stało: co chcesz zrobić i co widzisz zamiast tego.',
    howAttach: 'Dołącz do wiadomości pobrany plik albo wklej do niej skopiowany raport.',
    reportTitle: 'Raport diagnostyczny',
    preparing: 'Przygotowuję raport…',
    ready: 'Raport jest gotowy. Powstał w tej przeglądarce i nigdzie go nie wysłaliśmy: trafi do nas dopiero wtedy, gdy go prześlesz.',
    download: 'Pobierz raport',
    copy: 'Skopiuj raport',
    write: 'Napisz do nas',
    copied: 'Raport jest w schowku. Wklej go do wiadomości.',
    copyFailed: 'Nie udało się skopiować raportu. Pobierz go jako plik.',
    /* The message the button opens in the seeker's mail program. */
    mailSubject: 'Zgłoszenie błędu w Chatynkowie',
    mailBody: 'Co się stało:\n\n\n(Dołącz pobrany plik raportu albo wklej tutaj skopiowany raport.)',
    preview: 'Zobacz, co jest w raporcie',
    previewAria: 'Treść raportu',
    holdsTitle: 'Co zawiera raport',
    holdsBrowser: 'to, co strona zapisała w tej przeglądarce: odkryte Chatynki, odznaki, wybrany język i historię logowań,',
    holdsAccount: 'po zalogowaniu także dane konta: adres e-mail, pseudonim, sposób logowania i odkrycia zapisane w koncie,',
    holdsDevice: 'informacje o przeglądarce i urządzeniu: ich rodzaj i wersję, rozmiar ekranu, język i strefę czasową,',
    holdsSite: 'wersję strony i wynik próby połączenia z naszym serwerem.',
    withoutTitle: 'Czego w nim nie ma',
    withoutBody: 'Haseł ani kluczy logowania. Usuwamy je z raportu, zanim go zobaczysz, więc nikt nie zaloguje się nim na Twoje konto.',
  },
  /* The account deletion page (delete-account.html), the address the app
     stores point to: what the account holds, what deleting it removes,
     what stays, and the deletion itself for a signed-in seeker. */
  deleteAccountPage: {
    eyebrow: 'Konto zdobywcy',
    title: 'Usuń konto',
    lede: 'Możesz usunąć swoje konto w Chatynkowie w każdej chwili: tutaj, po zalogowaniu, albo w aplikacji na ekranie Konto. Usunięcie jest natychmiastowe i nieodwracalne.',
    removesTitle: 'Co zostanie usunięte',
    removesAccount: 'konto, czyli powiązanie z Twoim logowaniem Google lub Apple,',
    removesProfile: 'profil: pseudonim i zdjęcie, a z nimi Twój wpis w Rankingu Zdobywców,',
    removesFinds: 'odkrycia i elf zapisane w koncie oraz Twoje dane w Rankingu wsparcia.',
    keepsTitle: 'Co zostaje',
    keepsBody:
      'Kronika zapisana w przeglądarce i w aplikacji oraz elf w aplikacji na Twoich urządzeniach, bo te kopie są przechowywane lokalnie, nie na serwerze. Możesz je wyczyścić, usuwając dane strony w przeglądarce albo odinstalowując aplikację. Nie przechowujemy innych danych o Tobie (patrz polityka prywatności).',
    howTitle: 'Jak usunąć konto',
    howApp: 'W aplikacji: Profil, Konto, Usuń konto, potwierdź.',
    howWeb: 'Na tej stronie: zaloguj się kontem, które chcesz usunąć, naciśnij „Usuń konto” i potwierdź.',
    signInLead: 'Zaloguj się kontem, które chcesz usunąć.',
    contact:
      'Jeśli nie możesz się zalogować, napisz do nas przez Instagram lub Facebook (linki w stopce), podając adres e-mail konta; usuniemy je ręcznie.',
    doneTitle: 'Konto zostało usunięte',
    doneBody: 'Dziękujemy za wspólną wyprawę. Odkrycia zapisane w tej przeglądarce zostały na miejscu.',
    backToGame: 'Wróć do gry',
  },
  /* The story's player, where the recording is missing or stands in for one
     in the page's language. */
  player: {
    unavailable: 'Nagranie jest teraz niedostępne.',
    fallbackLanguage: 'Nagranie jest po polsku.',
  },
  /* The map's buttons that move the view: a way to pan without dragging. */
  mapPan: {
    groupAria: 'Przesuwanie mapy',
    up: 'Przesuń widok mapy w górę',
    down: 'Przesuń widok mapy w dół',
    left: 'Przesuń widok mapy w lewo',
    right: 'Przesuń widok mapy w prawo',
  },
  gallery: {
    listAria: 'Galeria zdjęć Chatynek',
    openPhoto: 'Powiększ zdjęcie {{index}} z {{count}}: {{description}}',
    lightboxAria: 'Zdjęcie {{index}} z {{count}}',
    closeAria: 'Zamknij podgląd',
    photoAlt: 'Baśniowa chatynka Elfów ukryta w lesie',
    photoAltNumbered: '{{description}}, zdjęcie {{index}} z {{count}}',
    previous: 'Poprzednie zdjęcie',
    next: 'Następne zdjęcie',
  },
}
