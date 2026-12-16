import test from 'node:test';
import assert from 'node:assert/strict';
import CheapRuler from '../index.js';
import * as turf from '@turf/turf';
import {readFileSync} from 'fs';

const lines = JSON.parse(readFileSync(new URL('fixtures/lines.json', import.meta.url)));

const points = Array.prototype.concat.apply([], lines);

const ruler = new CheapRuler(32.8351);
const milesRuler = new CheapRuler(32.8351, 'miles');

function assertErr(actual, expected, maxErr, description) {
    if (isNaN(actual) || isNaN(expected)) assert.fail(`${description} produced NaN`);
    const err = Math.abs((actual - expected) / expected);
    if (err > maxErr) assert.fail(`${description}, err: ${err}`);
}

test('cheapRuler constructor', () => {
    assert.throws(() => {
        const ruler = new CheapRuler();
        ruler.distance(null, null);
    }, 'errors without latitude');
    assert.throws(() => new CheapRuler(NaN), 'errors with NaN latitude');
    assert.throws(() => new CheapRuler(50, 'constructor'), 'errors with inherited key as unit');
});

test('distance', () => {
    for (let i = 0; i < points.length - 1; i++) {
        const expected = turf.distance(turf.point(points[i]), turf.point(points[i + 1]));
        const actual = ruler.distance(points[i], points[i + 1]);
        assertErr(expected, actual, 0.003, 'distance');
    }
    // distance within 0.3%
});

test('distance over dateline', () => {
    const p0 = [179.9, 32.7];
    const p1 = [-179.9, 32.9];
    const expected = turf.distance(turf.point(p0), turf.point(p1));
    const actual = ruler.distance(p0, p1);
    assertErr(expected, actual, 0.001, 'distance');
    // distance within 0.1%
});

test('distance in miles', () => {
    const d = ruler.distance([30.5, 32.8351], [30.51, 32.8451]);
    const d2 = milesRuler.distance([30.5, 32.8351], [30.51, 32.8451]);

    assertErr(d / d2, 1.609344, 1e-12, 'distance in miles');
    // distance in miles
});

test('bearing', () => {
    for (let i = 0; i < points.length - 1; i++) {
        const expected = turf.bearing(turf.point(points[i]), turf.point(points[i + 1]));
        const actual = ruler.bearing(points[i], points[i + 1]);
        assertErr(expected, actual, 0.005, 'bearing');
    }
    // bearing within 0.05%
});

test('bearing over dateline', () => {
    const p0 = [179.9, 32.7];
    const p1 = [-179.9, 32.9];
    const expected = turf.bearing(turf.point(p0), turf.point(p1));
    const actual = ruler.bearing(p0, p1);
    assertErr(expected, actual, 0.005, 'bearing');
    // bearing within 0.5%
});

test('destination', () => {
    for (let i = 0; i < points.length; i++) {
        const bearing = (i % 360) - 180;
        const expected = turf.destination(turf.point(points[i]), 1.0, bearing, {units: 'kilometers'}).geometry.coordinates;
        const actual = ruler.destination(points[i], 1.0, bearing);
        assertErr(expected[0], actual[0], 1e-6, 'destination longitude');
        assertErr(expected[1], actual[1], 1e-6, 'destination latitude');
    }
    // destination within 1e-6
});

test('lineDistance', () => {
    for (let i = 0; i < lines.length; i++) {
        const expected = turf.length(turf.lineString(lines[i]));
        const actual = ruler.lineDistance(lines[i]);
        assertErr(expected, actual, 0.003, 'lineDistance');
    }
    // lineDistance within 0.3%
});

test('area', () => {
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].length < 3) continue;
        const poly = turf.polygon([lines[i].concat([lines[i][0]])]);
        const expected = turf.area(poly) / 1e6;
        const actual = ruler.area([lines[i]]);
        assertErr(expected, actual, 0.003, 'area');
    }
    // area within 0.3%
});

test('area with a hole', () => {
    const holeRuler = new CheapRuler(50.5);
    const outer = [[-67.031, 50.458], [-66.929, 50.458], [-66.929, 50.534], [-67.031, 50.534], [-67.031, 50.458]];
    const hole = [[-67.0, 50.48], [-67.0, 50.51], [-66.96, 50.51], [-66.96, 50.48], [-67.0, 50.48]];
    const poly = [outer, hole];
    const expected = turf.area(turf.polygon(poly)) / 1e6;
    const actual = holeRuler.area(poly);
    assertErr(expected, actual, 0.005, 'area with a hole');
    // area with a hole within 0.5%
});

test('along', () => {
    for (let i = 0; i < lines.length; i++) {
        const line = turf.lineString(lines[i]);
        const dist = turf.length(line) / 2;
        const expected = turf.along(line, dist, {units: 'kilometers'}).geometry.coordinates;
        const actual = ruler.along(lines[i], dist);
        assertErr(expected[0], actual[0], 1e-6, 'along longitude');
        assertErr(expected[1], actual[1], 1e-6, 'along latitude');
    }
    // along point within 1e-6
});

test('along with dist <= 0', () => {
    assert.deepEqual(ruler.along(lines[0], -5), lines[0][0], 'first point');
});

test('along with dist > length', () => {
    assert.deepEqual(ruler.along(lines[0], 1000), lines[0][lines[0].length - 1], 'last point');
});

test('along over dateline', () => {
    const line = [[179.9, 32.7], [-179.9, 32.9]];
    const turfLine = turf.lineString(line);
    const dist = turf.length(turfLine) / 3;
    const expected = turf.along(turfLine, dist).geometry.coordinates;
    const actual = ruler.along(line, dist);

    assert.ok(ruler.distance(expected, actual) < 0.02);
});

test('pointOnLine', () => {
    // not Turf comparison because pointOnLine is bugged https://github.com/Turfjs/turf/issues/344
    const line = [[-77.031669, 38.878605], [-77.029609, 38.881946]];
    const p = [-77.034076, 38.882017];
    const result = ruler.pointOnLine(line, p);

    assert.deepEqual(result, {point: [-77.03052689033436, 38.880457324462576], index: 0, t: 0.5544221677861756, dist: 0.37461484020420416}, 'pointOnLine');
    assert.equal(result.dist, ruler.distance(p, result.point), 'dist matches distance to closest point');

    assert.equal(ruler.pointOnLine(line, [-80, 38]).t, 0, 't is not less than 0');
    assert.equal(ruler.pointOnLine(line, [-75, 38]).t, 1, 't is not bigger than 1');

});

test('pointOnLine over dateline', () => {
    const line = [[179.9, 32.7], [-179.9, 32.9]];
    const actual = ruler.pointOnLine(line, [180, 32.7]);
    assert.deepEqual(actual.point, [179.9416136283502, 32.7416136283502]);
});

test('pointToSegmentDistance', () => {
    const p = [-77.034076, 38.882017];
    const p0 = [-77.031669, 38.878605];
    const p1 = [-77.029609, 38.881946];
    const distance = ruler.pointToSegmentDistance(p, p0, p1);
    assert.equal(distance, 0.37461484020420416);
});

test('lineSlice', () => {
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const dist = ruler.lineDistance(line);
        const start = ruler.along(line, dist * 0.3);
        const stop = ruler.along(line, dist * 0.7);

        const expected = ruler.lineDistance(turf.lineSlice(
            turf.point(start), turf.point(stop), turf.lineString(line)).geometry.coordinates);

        const actual = ruler.lineDistance(ruler.lineSlice(start, stop, line));

        assertErr(expected, actual, 1e-5, 'lineSlice length');
    }
    // lineSlice length within 1e-5
});

test('lineSliceAlong', () => {
    for (let i = 0; i < lines.length; i++) {
        if (i === 46) continue; // skip due to Turf bug https://github.com/Turfjs/turf/issues/351

        const line = lines[i];
        const dist = ruler.lineDistance(line);
        const start = ruler.along(line, dist * 0.3);
        const stop = ruler.along(line, dist * 0.7);

        const expected = ruler.lineDistance(turf.lineSlice(
            turf.point(start), turf.point(stop), turf.lineString(line)).geometry.coordinates);
        const actual = ruler.lineDistance(ruler.lineSliceAlong(dist * 0.3, dist * 0.7, line));

        assertErr(expected, actual, 1e-5, 'lineSliceAlong length');
    }
    // lineSliceAlong length within 1e-5
});

test('lineSliceAlong with negative start', () => {
    const line = lines[0];
    const dist = ruler.lineDistance(line);
    const slice = ruler.lineSliceAlong(-1, dist * 0.5, line);
    assert.deepEqual(slice[0], line[0], 'starts at the beginning of the line');
});

test('lineSliceAlong with both distances before the line', () => {
    const line = [[30, 50], [31, 50]];
    assert.deepEqual(ruler.lineSliceAlong(-2, -1, line), [line[0]]);
    assert.deepEqual(ruler.lineSliceAlong(-1, -2, line), [line[0]]);
});

test('lineSliceAlong with stop 0 and duplicate first point', () => {
    const slice = ruler.lineSliceAlong(0, 0, [[30, 50], [30, 50], [30.1, 50.1]]);
    assert.deepEqual(slice, [[30, 50]]);
});

test('lineSliceAlong with start > stop', () => {
    const line = lines[0];
    const dist = ruler.lineDistance(line);
    assert.deepEqual(ruler.lineSliceAlong(dist * 0.7, dist * 0.3, line), ruler.lineSliceAlong(dist * 0.3, dist * 0.7, line));
});

test('lineSlice on a single-point line', () => {
    assert.deepEqual(ruler.lineSlice([30, 50], [31, 51], [[30.5, 50.5]]), [[30.5, 50.5]]);
});

test('lineSlice reverse', () => {
    const line = lines[0];
    const dist = ruler.lineDistance(line);
    const start = ruler.along(line, dist * 0.7);
    const stop = ruler.along(line, dist * 0.3);
    const actual = ruler.lineDistance(ruler.lineSlice(start, stop, line));
    assert.equal(actual, 0.018676476689649835, 'lineSlice reversed length');
});

test('bufferPoint', () => {
    for (let i = 0; i < points.length; i++) {
        const expected = turfPointBuffer(points[i], 0.1);
        const actual = milesRuler.bufferPoint(points[i], 0.1);
        assertErr(expected[0], actual[0], 2e-7, 'bufferPoint west');
        assertErr(expected[1], actual[1], 2e-7, 'bufferPoint east');
        assertErr(expected[2], actual[2], 2e-7, 'bufferPoint south');
        assertErr(expected[3], actual[3], 2e-7, 'bufferPoint north');
    }
    // point buffer error within 2e-7
});

test('bufferBBox', () => {
    const bbox = [30, 38, 40, 39];
    const bbox2 = ruler.bufferBBox(bbox, 1);
    assert.deepEqual(bbox2, [29.989319282570946, 37.99098299160844, 40.010680717429054, 39.00901700839156], 'bufferBBox');
});

test('insideBBox', () => {
    const bbox = [30, 38, 40, 39];
    assert.ok(ruler.insideBBox([35, 38.5], bbox), 'insideBBox inside');
    assert.ok(!ruler.insideBBox([45, 45], bbox), 'insideBBox outside');
});

test('insideBBox over dateline', () => {
    assert.ok(ruler.insideBBox([180, 32.8], [179.9, 32.7, -179.9, 32.9]));
    assert.ok(ruler.insideBBox([-180, 32.8], [179.9, 32.7, -179.9, 32.9]));
    assert.ok(!ruler.insideBBox([0, 32.8], [179.9, 32.7, -179.9, 32.9]));
});

test('insideBBox with a box wider than 180 degrees', () => {
    const bbox = [-120, -10, 120, 10];
    assert.ok(ruler.insideBBox([100, 0], bbox));
    assert.ok(ruler.insideBBox([-100, 0], bbox));
    assert.ok(!ruler.insideBBox([150, 0], bbox));
    assert.ok(ruler.insideBBox([170, 0], [-180, -90, 180, 90]));
});

test('cheapRuler.fromTile', () => {
    const ruler1 = new CheapRuler(50.5);
    const ruler2 = CheapRuler.fromTile(11041, 15);

    const p1 = [30.5, 50.5];
    const p2 = [30.51, 50.51];

    assertErr(ruler1.distance(p1, p2), ruler2.distance(p1, p2), 2e-5, 'cheapRuler.fromTile distance');

});

test('cheapRuler.units', () => {
    assert.equal(CheapRuler.units.kilometers, 1);
});

function turfPointBuffer(p, distance) {
    const dist = Math.sqrt(2) * distance;
    const pt = turf.point(p);
    const sw = turf.destination(pt, dist, -135, {units: 'miles'});
    const ne = turf.destination(pt, dist, 45, {units: 'miles'});
    return sw.geometry.coordinates.concat(ne.geometry.coordinates);
}
