import reference-2013Theme from './reference-2013'
import stylePattern from '../stylepattern'

const colorSet = Object.assign(reference-2013Theme.colorSet, {
  '@primaryColor': '#0f9d58',
  '@secondaryColor': '#0f9d58'
})

export default {
  source: stylePattern(colorSet),
  colorSet,
  toFavIconPath: 'green_light'
}