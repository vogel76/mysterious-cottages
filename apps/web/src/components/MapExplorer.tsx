import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Button, CloseIcon, CottageIcon, FoundIcon, IconButton, LinkButton, LocateIcon, NavigateIcon, PanDownIcon, PanLeftIcon, PanRightIcon, PanUpIcon, PinIcon, ResetViewIcon, SearchIcon, SpinnerIcon, ZoomInIcon, ZoomOutIcon, iconSize } from '../ui'
import L from 'leaflet'
import 'leaflet.markercluster'
import { COUNTRY_BOUNDS, countryAt, detectCountry, EUROPE_BOUNDS, countryName } from '@chatynkowo/core'
import { marked } from '../lib/markdown'
import { useTranslation } from 'react-i18next'
import type { Cottage } from '@chatynkowo/core'

type MapExplorerProps = {
  cottages: Cottage[]
  foundSlugs: Set<string>
  onOpenCode: () => void
}

type MapLevel = 'europa' | 'kraj' | 'region' | 'szlak'

const LEVEL_KEYS: Record<MapLevel, string> = {
  europa: 'map.levelEuropa',
  kraj: 'map.levelKraj',
  region: 'map.levelRegion',
  szlak: 'map.levelSzlak',
}

const EUROPE = L.latLngBounds(EUROPE_BOUNDS)

/* From this zoom the view is a neighbourhood rather than a country, and
   from TRAIL_ZOOM a single trail. */
const REGION_ZOOM = 9.5
const TRAIL_ZOOM = 13.5
/* Where the kraj rung starts over the sea or outside the country presets. */
const DEFAULT_KRAJ_ZOOM = 5.5

function cottageIcon(pinImg: string | undefined, found: boolean, active: boolean) {
  const inner = pinImg
    ? `<img class="cottage-marker-img" src="${pinImg}" alt="" />`
    : renderToStaticMarkup(<CottageIcon size={iconSize.xl} weight="fill" aria-hidden />)
  /* A found cottage's pin is green and the others' red-brown, which to many
     eyes is one colour: it also carries the mark the legend shows for it. */
  const mark = found
    ? renderToStaticMarkup(<span className="cottage-marker-found"><FoundIcon size={iconSize.md} weight="fill" aria-hidden /></span>)
    : ''
  return L.divIcon({
    className: 'cottage-marker-shell',
    html: `<span class="cottage-marker${pinImg ? ' is-custom' : ''}${found ? ' is-found' : ''}${active ? ' is-active' : ''}">${inner}${mark}</span>`,
    iconSize: [52, 58],
    iconAnchor: [26, 46],
    tooltipAnchor: [0, -42],
  })
}

/* A tooltip that follows the pointer's hover must let the pointer move onto
   it and read it there (a magnified screen shows only part of the map at a
   time), so it does not close the instant the pointer leaves the marker:
   the way from the marker to its tooltip keeps it open, and so does the
   tooltip itself. A press on the tooltip is a press on its marker. */
function keepTooltipHoverable(layer: L.Layer, onPress?: () => void) {
  let closing = 0
  const stay = () => window.clearTimeout(closing)
  const leave = () => {
    stay()
    closing = window.setTimeout(() => layer.closeTooltip(), 120)
  }
  layer.off('mouseout', layer.closeTooltip, layer)
  layer.on('mouseout', leave).on('mouseover', stay).on('remove', stay)
  layer.on('tooltipopen', ({ tooltip }) => {
    const element = tooltip.getElement()
    if (!element || element.dataset.hoverable) return
    element.dataset.hoverable = 'true'
    element.addEventListener('mouseenter', stay)
    element.addEventListener('mouseleave', leave)
    if (onPress) element.addEventListener('click', onPress)
  })
}

/* The room a marker under the keyboard's focus needs around itself: its
   focus ring, and above a cottage's marker its tooltip too. */
const FOCUS_ROOM = { marker: { top: 84, side: 64, bottom: 12 }, cluster: { top: 12, side: 12, bottom: 12 } }

export function MapExplorer({ cottages, foundSlugs, onOpenCode }: MapExplorerProps) {
  const { t, i18n } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef(new Map<string, L.Marker>())
  const searchAreaRef = useRef<L.Circle | null>(null)
  const [selected, setSelected] = useState<Cottage | null>(null)
  const selectedRef = useRef<Cottage | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const panelTitleRef = useRef<HTMLHeadingElement>(null)
  /* Counts the cottages chosen from the keyboard: each one sends the focus
     to the panel, also when it is the cottage already open. */
  const [keyboardChoices, setKeyboardChoices] = useState(0)
  /* What a choice made without the keyboard changed, for a screen reader:
     the focus stays where it was, so the panel is announced instead. */
  const [announcement, setAnnouncement] = useState('')
  const [level, setLevel] = useState<MapLevel>('kraj')
  const [canZoomIn, setCanZoomIn] = useState(true)
  const [canZoomOut, setCanZoomOut] = useState(false)
  const [query, setQuery] = useState('')
  const [searchMissed, setSearchMissed] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)
  const userLocationRef = useRef<L.LayerGroup | null>(null)
  const levelForZoomRef = useRef<(zoom: number) => MapLevel>(() => 'kraj')
  const [touchMapActive, setTouchMapActive] = useState(() => !window.matchMedia('(max-width: 760px)').matches)
  const touchShieldRef = useRef<HTMLButtonElement>(null)
  /* Set when the map was switched on or off from the keyboard: the button
     pressed leaves the page, and the focus goes on to what replaced it. */
  const touchHandoffRef = useRef(false)
  /* The country whose cottages the map opens on: the visitor's country when it
     has cottages (detected from the browser's languages — never geolocation),
     otherwise the only country in the data, otherwise none (Europe overview). */
  const homeCountry = useMemo(() => {
    const present = new Set(cottages.map((cottage) => cottage.country))
    const detected = detectCountry()
    if (detected && present.has(detected)) return detected
    return present.size === 1 ? [...present][0] : null
  }, [cottages])
  /* The "whole country" frame the map opens and resets to. Countries without a
     preset box (and the no-country Europe overview) frame their cottages. */
  const homeBounds = useMemo(() => {
    const preset = homeCountry ? COUNTRY_BOUNDS[homeCountry] : undefined
    if (preset) return L.latLngBounds(preset)
    const own = homeCountry ? cottages.filter((cottage) => cottage.country === homeCountry) : cottages
    return L.latLngBounds(own.map((cottage) => [cottage.lat, cottage.lng] as L.LatLngTuple)).pad(0.24)
  }, [cottages, homeCountry])
  /* The `lang` of a cottage's texts where they are not in the page's
     language (a Polish original standing in for a missing translation). */
  const pageLanguage = i18n.resolvedLanguage ?? i18n.language
  const foreign = (cottage: Cottage) => (cottage.language && cottage.language !== pageLanguage ? cottage.language : undefined)
  // Lookup so the setIcon loops (which iterate markers by slug) can find each
  // cottage's optional custom pin image without re-scanning the array.
  const cottageBySlug = useMemo(() => new Map(cottages.map((cottage) => [cottage.slug, cottage])), [cottages])

  const clearArea = useCallback(() => {
    if (searchAreaRef.current && mapRef.current) searchAreaRef.current.removeFrom(mapRef.current)
    searchAreaRef.current = null
  }, [])

  const chooseCottage = useCallback((cottage: Cottage, fromKeyboard = false) => {
    const map = mapRef.current
    if (!map) return
    clearArea()
    selectedRef.current = cottage
    setSelected(cottage)
    setLocateError(null)
    /* The panel opens away from the marker. A marker opened with a key hands
       the keyboard's focus to the panel; a pointer or the search leaves the
       focus where it is and has the panel announced. */
    if (fromKeyboard) setKeyboardChoices((count) => count + 1)
    setAnnouncement(fromKeyboard ? '' : t('map.shown', { title: cottage.title }))
    setLevel('szlak')
    markersRef.current.forEach((marker, slug) => {
      marker.setIcon(cottageIcon(cottageBySlug.get(slug)?.pin_custom_img, foundSlugs.has(slug), slug === cottage.slug))
    })
    searchAreaRef.current = L.circle([cottage.lat, cottage.lng], {
      pane: 'searchArea',
      radius: 360,
      className: 'search-area',
      color: '#d2a64d',
      fillColor: '#d2a64d',
      weight: 2,
      opacity: 0.95,
      fillOpacity: 0.12,
      dashArray: '8 8',
    }).addTo(map)
    const mobile = window.matchMedia('(max-width: 760px)').matches
    map.flyToBounds(searchAreaRef.current.getBounds(), {
      animate: true,
      duration: 1.2,
      maxZoom: 14.2,
      paddingTopLeft: [28, 88],
      paddingBottomRight: mobile ? [24, 320] : [420, 40],
    })
  }, [clearArea, cottageBySlug, foundSlugs, t])

  const closeCottage = useCallback(() => {
    /* The panel leaves the page, and a keyboard's focus inside it would be
       lost with it: it goes back to the cottage's marker, or to the map when
       the marker has since joined a cluster. Not scrolled to: a marker
       panned out of the map's frame must not pull the page after it. A
       pointer's press on the panel is left alone, as it has no place to
       keep. */
    const closing = selectedRef.current
    const focused = document.activeElement
    if (closing && focused instanceof HTMLElement && panelRef.current?.contains(focused) && focused.matches(':focus-visible')) {
      const target = [markersRef.current.get(closing.slug)?.getElement(), mapRef.current?.getContainer()]
        .find((element) => element?.isConnected)
      target?.focus({ preventScroll: true })
    }
    selectedRef.current = null
    setSelected(null)
    setAnnouncement('')
    clearArea()
    markersRef.current.forEach((marker, slug) => marker.setIcon(cottageIcon(cottageBySlug.get(slug)?.pin_custom_img, foundSlugs.has(slug), false)))
    const zoom = mapRef.current?.getZoom() ?? 9
    setLevel(levelForZoomRef.current(zoom))
  }, [clearArea, cottageBySlug, foundSlugs])

  const resetMap = useCallback(() => {
    closeCottage()
    setLocateError(null)
    mapRef.current?.flyToBounds(homeBounds, { animate: true, duration: 1.15 })
  }, [homeBounds, closeCottage])

  /* A press of a pan button moves the view by a third of the map, in the
     direction of the button: what a drag does, for a pointer that cannot
     drag. Leaflet keeps the move inside the map's bounds. */
  const panMap = useCallback((x: number, y: number) => {
    const map = mapRef.current
    if (!map) return
    const size = map.getSize()
    map.panBy([Math.round((size.x * x) / 3), Math.round((size.y * y) / 3)])
  }, [])

  /* Geolocation is requested here and only here — the browser's permission
     prompt appears the first time the visitor presses the locate button,
     never on page load. */
  const locateMe = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setLocateError('map.locateUnsupported')
      return
    }
    setLocating(true)
    setLocateError(null)
    const request = (timeout?: number) => navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        const map = mapRef.current
        if (!map) return
        const where = L.latLng(position.coords.latitude, position.coords.longitude)
        userLocationRef.current?.removeFrom(map)
        userLocationRef.current = null
        if (!EUROPE.contains(where)) {
          setLocateError('map.locateOutside')
          return
        }
        /* The dot is a picture with a name, not a button: the name is read
           where it stands, and its tooltip also opens under the keyboard's
           focus, not only under a pointer. */
        const dot = L.marker(where, {
          pane: 'searchArea',
          keyboard: true,
          icon: L.divIcon({
            className: 'user-location-shell',
            html: '<span class="user-location-dot"></span>',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        })
          .bindTooltip(t('map.youAreHere'), { direction: 'top', offset: [0, -12], className: 'fantasy-tooltip' })
          .on('add', () => {
            const element = dot.getElement()
            element?.setAttribute('role', 'img')
            element?.setAttribute('aria-label', t('map.youAreHere'))
          })
        keepTooltipHoverable(dot)
        userLocationRef.current = L.layerGroup([
          L.circle(where, {
            pane: 'searchArea',
            radius: Math.max(position.coords.accuracy, 25),
            className: 'user-location-accuracy',
            color: '#4d90d2',
            fillColor: '#4d90d2',
            weight: 1,
            opacity: 0.6,
            fillOpacity: 0.12,
          }),
          dot,
        ]).addTo(map)
        map.flyTo(where, Math.max(map.getZoom(), 14), { duration: 1.3 })
      },
      (error) => {
        setLocating(false)
        setLocateError(error.code === error.PERMISSION_DENIED ? 'map.locateDenied' : 'map.locateFail')
      },
      { enableHighAccuracy: true, timeout, maximumAge: 30000 },
    )
    /* Chromium keeps the timeout clock running while the permission prompt is
       open, so a first-ever request times out while the visitor is still
       reading it. Enforce the timeout only when permission is already granted;
       a pending prompt settles the call on its own (grant, deny or dismiss). */
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((status) => request(status.state === 'granted' ? 12000 : undefined))
        .catch(() => request(12000))
    } else {
      request(12000)
    }
  }, [t])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const map = L.map(container, {
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      minZoom: 3,
      maxZoom: 18,
      maxBounds: EUROPE.pad(0.08),
      maxBoundsViscosity: 0.82,
      keyboard: true,
      scrollWheelZoom: true,
    })
    mapRef.current = map

    ;([
      ['searchArea', 360],
      ['cottages', 450],
    ] as const).forEach(([name, zIndex]) => {
      const pane = map.createPane(name)
      pane.style.zIndex = String(zIndex)
    })

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      /* English words in every language of the page. */
      attribution: '&copy; <span lang="en">OpenStreetMap contributors</span>',
      minZoom: 3,
      maxZoom: 18,
      noWrap: true,
      keepBuffer: 2,
      className: 'base-map-tiles',
    }).addTo(map)
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map)

    const clusters = L.markerClusterGroup({
      maxClusterRadius: (zoom) => (zoom < 11 ? 74 : 48),
      disableClusteringAtZoom: 15,
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      animate: true,
      clusterPane: 'cottages',
      iconCreateFunction(cluster) {
        const count = cluster.getChildCount()
        /* Leaflet makes the cluster a button, and a bare number names
           nothing: the count is for the eye, the hidden words say what the
           button holds and does. */
        return L.divIcon({
          className: 'cottage-cluster-shell',
          html: renderToStaticMarkup(
            <span className="cottage-cluster">
              <CottageIcon size={iconSize.md} weight="fill" aria-hidden />
              <strong aria-hidden="true">{count}</strong>
              <span className="sr-only">{t('map.clusterAria', { count })}</span>
            </span>,
          ),
          iconSize: [58, 58],
          iconAnchor: [29, 29],
        })
      },
    }).addTo(map)
    /* The cluster plugin zooms in on Enter alone; Space, the other key of a
       button, does the same here and, like the plugin, leaves the focus on
       the map, since the cluster's own element is gone after the zoom. */
    clusters.on('clusterkeydown', (event) => {
      const { layer, originalEvent } = event as L.LeafletEvent & { layer: L.MarkerCluster; originalEvent: KeyboardEvent }
      if (originalEvent.key !== ' ' || originalEvent.repeat) return
      originalEvent.preventDefault()
      layer.zoomToBounds()
      container.focus()
    })

    /* A title as the tooltip's text, never as its markup, and marked with
       its language where that is not the page's. */
    const tooltipLabel = (cottage: Cottage) => {
      const label = document.createElement('span')
      label.textContent = cottage.title
      if (cottage.language && cottage.language !== i18n.resolvedLanguage) label.lang = cottage.language
      return label
    }

    cottages.forEach((cottage) => {
      const found = foundSlugs.has(cottage.slug)
      const marker = L.marker([cottage.lat, cottage.lng], {
        pane: 'cottages',
        icon: cottageIcon(cottage.pin_custom_img, found, false),
        keyboard: true,
        riseOnHover: true,
        title: t('map.openMarker', { title: cottage.title }),
      })
        .bindTooltip(tooltipLabel(cottage), { direction: 'top', offset: [0, -40], className: 'fantasy-tooltip' })
        .on('click', () => chooseCottage(cottage))
        /* Leaflet makes the marker a focusable button, but turns Enter into
           a click only for a marker with a popup; this one opens the panel,
           so the two keys of a button are answered here. On keydown, not
           keypress: closing the panel returns the focus to the marker, and
           the rest of that key press must not open the panel again. */
        .on('keydown', ({ originalEvent }) => {
          if (originalEvent.repeat || (originalEvent.key !== 'Enter' && originalEvent.key !== ' ')) return
          originalEvent.preventDefault() // Space would scroll the page.
          chooseCottage(cottage, true)
        })
      /* What the pin's colour and mark say to the eye, the button's name
         says to a screen reader. Set each time the marker comes back out
         of a cluster, as Leaflet builds its element anew. */
      if (found) marker.on('add', () => marker.getElement()?.setAttribute('aria-label', t('map.openMarkerFound', { title: cottage.title })))
      keepTooltipHoverable(marker, () => chooseCottage(cottage))
      clusters.addLayer(marker)
      markersRef.current.set(cottage.slug, marker)
    })

    /* Escape puts away an open tooltip without the pointer or the focus
       having to leave its marker, and only the tooltip: the panel or a
       menu waits for the next press. */
    const dismissTooltips = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || container.closest('[inert]')) return
      let dismissed = false
      map.eachLayer((layer) => {
        if (!(layer instanceof L.Tooltip)) return
        map.closeTooltip(layer)
        dismissed = true
      })
      if (dismissed) event.stopPropagation()
    }
    document.addEventListener('keydown', dismissTooltips, true)

    /* The search bar, the controls, the legend and the open panel lie over
       the map, and Leaflet only keeps a focused marker inside the map's
       frame: one that takes the keyboard's focus under any of them is
       moved into the clear, with room for its ring and its tooltip, and
       the page follows it. Returns whether anything had to move. */
    const reveal = (icon: HTMLElement) => {
      const explorer = container.parentElement
      if (!explorer) return false
      /* A marker outside the frame is brought into it by the browser, which
         scrolls the map's own box for the focus; Leaflet undoes that scroll
         a moment later. Undone here first, so that the marker is measured
         where it will really stand. */
      container.scrollTop = 0
      container.scrollLeft = 0
      const frame = container.getBoundingClientRect()
      const free = { top: frame.top, right: frame.right, bottom: frame.bottom, left: frame.left }
      explorer.querySelectorAll<HTMLElement>('.map-topbar, .map-controls, .map-controls__group, .map-pan, .map-legend, .map-tip, .map-touch-exit, .cottage-panel').forEach((element) => {
        const box = element.getBoundingClientRect()
        if (!box.width || !box.height || getComputedStyle(element).visibility === 'hidden') return
        /* Each lies along one edge of the map: the edge from which it
           takes the least of the map is the one it takes room from. */
        const takes = [
          ['top', (box.bottom - frame.top) * frame.width], ['bottom', (frame.bottom - box.top) * frame.width],
          ['left', (box.right - frame.left) * frame.height], ['right', (frame.right - box.left) * frame.height],
        ] as const
        const [edge] = takes.reduce((least, next) => (next[1] < least[1] ? next : least))
        if (edge === 'top') free.top = Math.max(free.top, box.bottom)
        if (edge === 'bottom') free.bottom = Math.min(free.bottom, box.top)
        if (edge === 'left') free.left = Math.max(free.left, box.right)
        if (edge === 'right') free.right = Math.min(free.right, box.left)
      })
      const room = icon.classList.contains('cottage-cluster-shell') ? FOCUS_ROOM.cluster : FOCUS_ROOM.marker
      const box = icon.getBoundingClientRect()
      const along = (start: number, end: number, before: number, after: number, from: number, to: number) => {
        /* Too little room for the marker with its ring and tooltip: the
           marker itself comes first, and is centred where even it does
           not fit. */
        const fits = end - start + before + after <= to - from
        if (end - start > to - from) return (start + end) / 2 - (from + to) / 2
        const low = start - (fits ? before : 0)
        const high = end + (fits ? after : 0)
        return low < from ? low - from : high > to ? high - to : 0
      }
      const offset = L.point(
        along(box.left, box.right, room.side, room.side, free.left, free.right),
        along(box.top, box.bottom, room.top, room.bottom, free.top, free.bottom),
      ).round()
      if (offset.x || offset.y) map.panBy(offset)
      /* The frame can be taller than the window, so a marker clear of the
         map's chrome may still lie below the fold or under the site's
         header. */
      const header = document.querySelector('.site-header')
      const ceiling = header && getComputedStyle(header).position === 'sticky' ? Math.max(0, header.getBoundingClientRect().bottom) : 0
      const above = Math.round(box.top - offset.y - room.top - ceiling)
      const below = Math.round(box.bottom - offset.y + room.bottom - window.innerHeight)
      const scroll = above < 0 ? above : below > 0 ? below : 0
      if (scroll) window.scrollBy({ top: scroll })
      return Boolean(offset.x || offset.y || scroll)
    }

    /* Tab held down goes through the markers faster than the map moves, and
       the markers themselves come and go as it does: once the map has come
       to rest, the focused one is looked at again, and moved again if it
       still does not stand in the clear. A few times at most, and never
       while the map is on its way: a move cut short reports its end as
       well, and answering each of those would chase the map away. A move
       the visitor makes by hand ends the watch. */
    const REST_MS = 320
    let revealing: HTMLElement | null = null
    let corrections = 0
    let settling = 0
    const revealFocused = (event: FocusEvent) => {
      const icon = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.leaflet-marker-icon') : null
      if (!icon || !icon.matches(':focus-visible')) return
      revealing = icon
      corrections = 0
      reveal(icon)
    }
    const settleFocused = () => {
      window.clearTimeout(settling)
      if (!revealing) return
      settling = window.setTimeout(() => {
        if (!revealing) return
        if (!revealing.isConnected) {
          /* The map let go of the marker as it moved (it keeps only those
             near the view) and the focus fell to the page: the map takes
             it, so that Tab goes on from here and not from the top. */
          if (document.activeElement === document.body) container.focus({ preventScroll: true })
          revealing = null
        } else if (document.activeElement !== revealing || corrections >= 3 || !reveal(revealing)) {
          revealing = null
        } else {
          corrections += 1
        }
      }, REST_MS)
    }
    const endReveal = () => {
      window.clearTimeout(settling)
      revealing = null
    }
    container.addEventListener('focusin', revealFocused)
    map.on('moveend', settleFocused)
    map.on('dragstart zoomstart', endReveal)

    /* The level indicator describes what the view shows: europa until the
       country under the map's centre fills the view's longer side (not just
       fits inside it — a narrow view spans a country's width long before it
       stops showing the neighbours), kraj from there, then a neighbourhood,
       then a single trail. The map floor fits Europe and is recomputed on
       resize. */
    const tierPadding = () => L.point(container.clientWidth < 760 ? 32 : 64, container.clientWidth < 760 ? 80 : 64)
    const krajMinZoom = () => {
      const center = map.getCenter()
      const country = countryAt({ lat: center.lat, lng: center.lng })
      return country ? map.getBoundsZoom(L.latLngBounds(COUNTRY_BOUNDS[country]), true, tierPadding()) - 0.2 : DEFAULT_KRAJ_ZOOM
    }
    const levelForZoom = (zoom: number): MapLevel => {
      if (zoom < krajMinZoom() - 0.45) return 'europa'
      if (zoom < REGION_ZOOM) return 'kraj'
      return zoom < TRAIL_ZOOM ? 'region' : 'szlak'
    }
    levelForZoomRef.current = levelForZoom
    const updatePresentation = () => {
      const zoom = map.getZoom()
      const reality = Math.max(0, Math.min(1, (zoom - 9) / 4))
      container.style.setProperty('--map-reality', reality.toFixed(3))
      const nextLevel = levelForZoom(zoom)
      container.dataset.level = nextLevel
      setCanZoomOut(zoom > map.getMinZoom() + 0.01)
      setCanZoomIn(zoom < map.getMaxZoom() - 0.01)
      if (!selectedRef.current) setLevel(nextLevel)
    }
    const syncZoomTiers = () => {
      const nextMinimum = Math.max(3, map.getBoundsZoom(EUROPE, false, tierPadding()))
      map.setMinZoom(nextMinimum)
      if (map.getZoom() < nextMinimum) map.setZoom(nextMinimum, { animate: false })
    }
    map.on('zoom', updatePresentation)
    map.on('zoomend', updatePresentation)
    map.on('moveend', updatePresentation)
    map.fitBounds(homeBounds, { animate: false, padding: [48, 48] })
    syncZoomTiers()
    updatePresentation()

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false })
      syncZoomTiers()
      updatePresentation()
    })
    resizeObserver.observe(container)

    return () => {
      resizeObserver.disconnect()
      document.removeEventListener('keydown', dismissTooltips, true)
      container.removeEventListener('focusin', revealFocused)
      window.clearTimeout(settling)
      map.off()
      map.remove()
      mapRef.current = null
      markersRef.current.clear()
      searchAreaRef.current = null
      userLocationRef.current = null
    }
    // The marker titles are markup injected into Leaflet, so the whole map is
    // rebuilt when the interface language changes.
  }, [homeBounds, homeCountry, chooseCottage, cottages, foundSlugs, i18n.resolvedLanguage, t])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !window.matchMedia('(max-width: 760px)').matches) return
    const method = touchMapActive ? 'enable' : 'disable'
    map.dragging[method]()
    map.touchZoom[method]()
    map.doubleClickZoom[method]()
    map.scrollWheelZoom.disable()
  }, [touchMapActive])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)')
    const handleBreakpoint = (event: MediaQueryListEvent) => setTouchMapActive(!event.matches)
    query.addEventListener('change', handleBreakpoint)
    return () => query.removeEventListener('change', handleBreakpoint)
  }, [])

  /* Cottages reload when the language changes — an open side panel must show
     the freshly loaded copy of the same cottage, not the stale one. */
  useEffect(() => {
    const current = selectedRef.current
    if (!current) return
    const refreshed = cottages.find((cottage) => cottage.slug === current.slug)
    if (refreshed && refreshed !== current) {
      selectedRef.current = refreshed
      setSelected(refreshed)
    }
  }, [cottages])

  /* A cottage chosen from the keyboard opens its panel beside the map, away
     from its marker: the focus follows, to the panel's heading. Without the
     browser's own jump to the focused element (on a phone the panel is a
     sheet still sliding in from below the map, and the page would scroll to
     where it starts); on the wide layout the heading is then brought into
     view if it is not already. */
  useEffect(() => {
    const title = panelTitleRef.current
    if (!keyboardChoices || !title) return
    title.focus({ preventScroll: true })
    if (!window.matchMedia('(max-width: 760px)').matches) title.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [keyboardChoices])

  /* On a phone the map waits behind a button until it is switched on, and
     is switched off by another: each button leaves the page when pressed.
     Pressed from the keyboard, it hands the focus on: to the map once it is
     on, back to the first button once it is off. */
  useEffect(() => {
    if (!touchHandoffRef.current) return
    touchHandoffRef.current = false
    const next = touchMapActive ? containerRef.current : touchShieldRef.current
    next?.focus({ preventScroll: true })
  }, [touchMapActive])

  /* On a narrow screen the open panel is a sheet that covers the map up to
     the search bar, markers and all. Under it they leave the keyboard's
     order, where their focus could not be seen, and return when the sheet
     closes; a pointer still reaches the ones that show above it. Markers
     come and go as the map moves, and the map itself is rebuilt when the
     language or the finds change, so the whole of it is watched. */
  const sheetOpen = Boolean(selected)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const narrow = window.matchMedia('(max-width: 760px)')
    const apply = () => {
      const tabIndex = sheetOpen && narrow.matches ? -1 : 0
      container.querySelectorAll<HTMLElement>('.leaflet-marker-icon').forEach((icon) => {
        if (icon.tabIndex !== tabIndex) icon.tabIndex = tabIndex
      })
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(container, { childList: true, subtree: true })
    narrow.addEventListener('change', apply)
    return () => {
      observer.disconnect()
      narrow.removeEventListener('change', apply)
    }
  }, [sheetOpen])

  function submitSearch(event: React.FormEvent) {
    event.preventDefault()
    const locale = i18n.resolvedLanguage ?? 'pl'
    const normalized = query.trim().toLocaleLowerCase(locale)
    const match = cottages.find((cottage) => cottage.title.toLocaleLowerCase(locale).includes(normalized))
    if (!normalized || !match) {
      /* The search has let go of the cottage it showed: its panel lies
         where the message stands (on a phone its sheet leaves the message
         no room), and a message under it would be said and not seen. */
      if (selectedRef.current) closeCottage()
      setSearchMissed(true)
      return
    }
    setSearchMissed(false)
    chooseCottage(match)
  }

  return (
    <div className={`map-explorer${selected ? ' has-selection' : ''}${touchMapActive ? '' : ' is-touch-locked'}`}>
      {/* Behind the button that switches it on, the map is out of reach of
          a pointer, and so it is of the keyboard and of a screen reader. */}
      <div ref={containerRef} className="fantasy-map" role="region" aria-label={t('map.interactiveAria')} inert={!touchMapActive} />
      <div className="map-vignette" aria-hidden="true" />

      {!touchMapActive && (
        <button
          ref={touchShieldRef}
          className="map-touch-shield"
          type="button"
          onClick={(event) => {
            touchHandoffRef.current = event.currentTarget.matches(':focus-visible')
            setTouchMapActive(true)
          }}
        >
          <span><PinIcon size={iconSize.lg} weight="fill" /> {t('map.enable')}</span>
          <small>{t('map.enableHint')}</small>
        </button>
      )}
      {touchMapActive && (
        <button
          className="map-touch-exit"
          type="button"
          onClick={(event) => {
            touchHandoffRef.current = event.currentTarget.matches(':focus-visible')
            setTouchMapActive(false)
          }}
        >
          {t('map.exitTouch')}
        </button>
      )}

      <div className="map-topbar">
        <div className="map-level" aria-live="polite">
          <span>{t('map.levelLabel')}</span>
          <strong>{t(LEVEL_KEYS[level])}</strong>
        </div>
        <form className="map-search" onSubmit={submitSearch}>
          <label className="sr-only" htmlFor="map-search-input">{t('map.searchLabel')}</label>
          <SearchIcon size={iconSize.md} aria-hidden />
          <input
            id="map-search-input"
            list="cottage-names"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('map.searchLabel')}
          />
          <datalist id="cottage-names">
            {cottages.map((cottage) => <option key={cottage.slug} value={cottage.title} />)}
          </datalist>
          <button type="submit">{t('map.searchSubmit')}</button>
        </form>
        {/* In the bar, so that a message stands under the search wherever
            the bar's rows put it, at any width and in either language. */}
        {searchMissed && <p className="map-search-error" role="alert">{t('map.searchMiss')}</p>}
        {locateError && <p className="map-search-error" role="alert">{t(locateError)}</p>}
      </div>

      {/* Two groups: one column on a wide screen; on a phone the zoom pair
          stands under the map's level and the other two stay at the map's
          foot. Zooming must not need a pinch (WCAG 2.5.1), so the pair
          shows on every screen. */}
      <nav className="map-controls" aria-label={t('map.controlsAria')}>
        <div className="map-controls__group map-controls__group--zoom">
          <button type="button" disabled={!canZoomIn} onClick={() => mapRef.current?.zoomIn(0.5)} aria-label={t('map.zoomIn')}><ZoomInIcon size={iconSize.md} /></button>
          <button type="button" disabled={!canZoomOut} onClick={() => mapRef.current?.zoomOut(0.5)} aria-label={t('map.zoomOut')}><ZoomOutIcon size={iconSize.md} /></button>
        </div>
        <div className="map-controls__group map-controls__group--view">
          <button type="button" onClick={resetMap} aria-label={t('map.resetView')}><ResetViewIcon size={iconSize.md} /></button>
          <button type="button" onClick={locateMe} disabled={locating} aria-busy={locating} aria-label={t('map.locate')}>
            {locating ? <SpinnerIcon size={iconSize.md} className="locate-spinner" /> : <LocateIcon size={iconSize.md} />}
          </button>
        </div>
      </nav>

      {/* The view moves by a press as well as by a drag (WCAG 2.5.7): four
          buttons laid out as the directions they move it in. */}
      <div className="map-pan" role="group" aria-label={t('mapPan.groupAria')}>
        <button type="button" className="map-pan__up" onClick={() => panMap(0, -1)} aria-label={t('mapPan.up')}><PanUpIcon size={iconSize.sm} /></button>
        <button type="button" className="map-pan__left" onClick={() => panMap(-1, 0)} aria-label={t('mapPan.left')}><PanLeftIcon size={iconSize.sm} /></button>
        <button type="button" className="map-pan__right" onClick={() => panMap(1, 0)} aria-label={t('mapPan.right')}><PanRightIcon size={iconSize.sm} /></button>
        <button type="button" className="map-pan__down" onClick={() => panMap(0, 1)} aria-label={t('mapPan.down')}><PanDownIcon size={iconSize.sm} /></button>
      </div>

      <div className="map-legend" role="group" aria-label={t('map.legendAria')}>
        <span><CottageIcon size={iconSize.md} weight="fill" /> {t('map.legendCottage')}</span>
        <span><FoundIcon size={iconSize.md} weight="fill" /> {t('map.legendFound')}</span>
        <span><i className="legend-area" /> {t('map.legendArea')}</span>
      </div>

      {!selected && (
        <p className="map-tip"><SearchIcon size={iconSize.md} aria-hidden /> {t('map.tip')}</p>
      )}

      {/* Always on the page, so that a change of its text is announced. */}
      <p className="sr-only" role="status">{announcement}</p>

      {selected && (
        <section
          ref={panelRef}
          className="cottage-panel"
          aria-label={t('map.panelAria', { title: selected.title })}
          onKeyDown={(event) => { if (event.key === 'Escape') closeCottage() }}
        >
          <div className="cottage-panel-handle" aria-hidden="true" />
          <IconButton className="panel-close" label={t('map.closePanel')} onClick={closeCottage}><CloseIcon size={iconSize.md} /></IconButton>
          <p className="cottage-region">{countryName(selected.country, i18n.resolvedLanguage ?? i18n.language)}</p>
          <h3 ref={panelTitleRef} tabIndex={-1} lang={foreign(selected)}>{selected.title}</h3>
          <p className="cottage-resident">{t('map.residentPrefix')} <strong lang={selected.occupant ? foreign(selected) : undefined}>{selected.occupant || t('map.defaultOccupant')}</strong></p>
          {foundSlugs.has(selected.slug) ? (
            <p className="found-notice"><FoundIcon size={iconSize.md} weight="fill" /> {t('map.alreadyInTreasury')}</p>
          ) : (
            <p className="cottage-clue">{t('map.clue')}</p>
          )}
          {selected.arrivalMarkdown && (
            <div className="arrival-guide" lang={foreign(selected)} dangerouslySetInnerHTML={{ __html: marked.parse(selected.arrivalMarkdown) as string }} />
          )}
          <div className="cottage-panel-actions">
            <LinkButton
              variant="primary"
              href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`}
              target="_blank"
              rel="noreferrer"
              aria-label={t('common.opensInNewTab', { label: t('map.navigate') })}
            >
              <NavigateIcon size={iconSize.md} weight="fill" /> {t('map.navigate')}
            </LinkButton>
            <Button variant="ghost" onClick={onOpenCode}>
              <PinIcon size={iconSize.md} /> {t('map.haveCode')}
            </Button>
          </div>
        </section>
      )}
    </div>
  )
}
