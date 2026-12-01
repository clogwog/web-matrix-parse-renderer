import assert from "node:assert/strict";
import test from "node:test";
import { compileSources } from "../src/cpp/compile.js";
import { createSession } from "../src/cpp/interpreter.js";
import { createClock } from "../src/matrix/clock.js";
import { readPixel } from "../src/matrix/virtual-matrix.js";
import { sunlightArgv } from "../src/projects/sunlightclock/argv.js";
import { SUNLIGHT_ENTRIES, loadSunlightFiles } from "../src/projects/sunlightclock/load.js";

test("sunlight demo query passes --demo and a speed", () =>
{
    assert.deepEqual(sunlightArgv(""), ["sunlightclock"]);
    assert.deepEqual(sunlightArgv("?project=sunlightclock"), ["sunlightclock"]);
    assert.deepEqual(sunlightArgv("?demo=0"), ["sunlightclock"]);
    assert.deepEqual(sunlightArgv("?project=sunlightclock&demo=1"), ["sunlightclock", "--demo", "--demo-speed", "60"]);
    assert.deepEqual(sunlightArgv("?demo=1&speed=30"), ["sunlightclock", "--demo", "--demo-speed", "30"]);
    assert.deepEqual(sunlightArgv("?demo=yes&speed=nope"), ["sunlightclock", "--demo", "--demo-speed", "60"]);
    assert.deepEqual(sunlightArgv("?demo=1&speed=9000"), ["sunlightclock", "--demo", "--demo-speed", "1440"]);
});

test("sunlightclock draws Melbourne noon and night, then moves with the clock", async () =>
{
    const files = await loadSunlightFiles();
    const program = compileSources(files, SUNLIGHT_ENTRIES);
    const noon = draw(program, files, ["sunlightclock"], melbourne(2026, 11, 30, 13, 8));
    assert.equal(noon.done, false);
    assert.equal(noon.frame.width, 32);
    assert.equal(noon.frame.height, 32);
    assert.equal(noon.frame.brightness, 50);
    assert.deepEqual(readPixel(noon.frame, 16, 8), [49, 129, 234]);
    assert.deepEqual(readPixel(noon.frame, 4, 28), [46, 130, 36]);

    const night = draw(program, files, ["sunlightclock"], melbourne(2026, 11, 30, 23, 30));
    assert.deepEqual(readPixel(night.frame, 16, 4), [9, 6, 40]);
    assert.deepEqual(readPixel(night.frame, 16, 28), [52, 40, 24]);

    const when = melbourne(2026, 11, 30, 13, 8);
    const session = open(program, files, ["sunlightclock"], when);
    const first = session.step(when);
    const same = session.step(when);
    const later = session.step(when + 60 * 1000);
    assert.equal(bufferDelta(first.frame.pixels, same.frame.pixels), 0);
    assert.ok(bufferDelta(first.frame.pixels, later.frame.pixels) > 0);

    const demoWhen = melbourne(2026, 11, 30, 13, 0);
    const demo = open(program, files, ["sunlightclock", "--demo", "--demo-speed", "60"], demoWhen);
    const start = demo.step(demoWhen);
    demo.step(demoWhen);
    const hourLater = demo.step(demoWhen + 1000);
    assert.ok(bufferDelta(start.frame.pixels, hourLater.frame.pixels) > 0);
    assert.equal(start.frame.brightness, 50);

    const nightEarly = draw(program, files, ["sunlightclock"], melbourne(2026, 11, 24, 23, 0));
    const nightLater = draw(program, files, ["sunlightclock"], melbourne(2026, 11, 25, 3, 0));
    const earlyStars = starSpots(nightEarly.frame);
    const laterStars = starSpots(nightLater.frame);
    assert.ok(earlyStars.length >= 5);
    assert.ok(laterStars.length >= 5);
    assert.notDeepEqual(earlyStars, laterStars);

    const flock = open(program, files, ["sunlightclock"], when);
    const left = birdXs(flock.step(when).frame);
    flock.step(when + 500);
    const right = birdXs(flock.step(when + 1000).frame);
    assert.ok(left.length > 0);
    assert.ok(right.length > 0);
    assert.notDeepEqual(left, right);
});

function starSpots(frame)
{
    const spots = [];
    for (let y = 6; y < 26; y++)
    {
        for (let x = 0; x < frame.width; x++)
        {
            const px = readPixel(frame, x, y);
            if (px[0] + px[1] + px[2] > 120)
            {
                spots.push(x + "," + y);
            }
        }
    }
    return spots;
}

function birdXs(frame)
{
    const xs = [];
    for (let y = 0; y < frame.height; y++)
    {
        for (let x = 0; x < frame.width; x++)
        {
            const px = readPixel(frame, x, y);
            if (px[0] === 20 && px[1] === 24 && px[2] === 40)
            {
                xs.push(x);
            }
        }
    }
    return xs;
}

function melbourne(year, month, day, hour, minute)
{
    return Date.UTC(year, month - 1, day, hour - 11, minute, 0);
}

function open(program, files, argv, when)
{
    return createSession(program, {
        clock: createClock(when),
        files,
        argc: argv.length,
        argv
    });
}

function draw(program, files, argv, when)
{
    return open(program, files, argv, when).step(when);
}

function bufferDelta(a, b)
{
    let n = 0;
    for (let i = 0; i < a.length; i++)
    {
        if (a[i] !== b[i])
        {
            n++;
        }
    }
    return n;
}
