// import で使うための入口。中身は flat.js(普通の <script> でも読める形)。
import './flat.js';
export const { initRoads, checkInit, deriveTypes, simulate, allOrders, headingName, baseCells, roadCells, riseOf, levelOf, lift, videoOf, turned, splitPath } = globalThis.HitoRules;
