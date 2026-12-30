import { createElement, forwardRef } from 'react';
import * as Svg from 'react-native-svg';

/**
 * Draws lucide icons on web, in place of the library's own helper. That one also gives each shape the size of the
 * whole icon, so a rectangle, such as the one in a phone or a calendar, came out as a square.
 */
const LINE = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
const tag = (name) => Svg[name.charAt(0).toUpperCase() + name.slice(1)];
export default function createLucideIcon({ name, node }) {
  const Icon = forwardRef(({ color = 'currentColor', size = 24, strokeWidth = 2 }, ref) => createElement(
    Svg.Svg, { ref, viewBox: '0 0 24 24', width: size, height: size, ...LINE },
    ...node.map(([shape, { key, ...attributes }]) => createElement(tag(shape), { ...LINE, stroke: color, strokeWidth, ...attributes, key })),
  ));
  Icon.displayName = name;
  return Icon;
}
