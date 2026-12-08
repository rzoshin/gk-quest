# @gk-quest/figures

Pure renderers for lesson illustrations defined in `content/modules/*/figures.yaml`.

- `renderMap(figure, basemap, { disputed })` returns an SVG string: districts coloured by region,
  hatched sub-regions, labelled markers, and the basemap attribution.
- `renderTimeline(figure, { disputed })` returns an ordered-list HTML fragment.

Elements that link a fact with an open flag are drawn in orange with a "disputed" mark.
No I/O: the caller loads the figure and basemap (see `@gk-quest/content-schema`).
