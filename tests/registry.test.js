import assert from "node:assert/strict";
import test from "node:test";
import { findProject, listProjects, registerProject } from "../src/projects/registry.js";

test("registry lists the eleven projects and accepts another project", () =>
{
    const before = listProjects();
    assert.equal(before.length, 11);
    assert.equal(before[0].id, "pacmanclock");
    assert.equal(before[1].id, "pongclock");
    assert.equal(before[2].id, "matrixclock");
    assert.equal(before[3].id, "tetrisclock");
    assert.equal(before[4].id, "plasmaclock");
    assert.equal(before[5].id, "snakeclock");
    assert.equal(before[6].id, "marioclock");
    assert.equal(before[7].id, "gameoflifegame");
    assert.equal(before[8].id, "dancemonkey");
    assert.equal(before[9].id, "rexie");
    assert.equal(before[10].id, "sunlightclock");
    assert.equal(before[0].repo, "https://github.com/clogwog/pacmanclock");
    assert.equal(before[1].repo, "https://github.com/clogwog/pongclock");
    assert.equal(before[2].repo, "https://github.com/clogwog/matrixclock");
    assert.equal(before[3].repo, "https://github.com/clogwog/tetrisclock");
    assert.equal(before[4].repo, "https://github.com/clogwog/plasmaclock");
    assert.equal(before[5].repo, "https://github.com/clogwog/snakeclock");
    assert.equal(before[6].repo, "https://github.com/clogwog/marioclock");
    assert.equal(before[7].repo, "https://github.com/clogwog/gameoflifegame");
    assert.equal(before[8].repo, "https://github.com/clogwog/dancemonkey");
    assert.equal(before[9].repo, "https://github.com/clogwog/rexie");
    assert.equal(before[10].repo, "https://github.com/clogwog/sunlightclock");
    assert.equal(before[0].thumb, "css/thumbs/pacmanclock.png");
    assert.equal(before[3].thumb, "css/thumbs/tetrisclock.png");
    assert.equal(before[4].thumb, "css/thumbs/plasmaclock.png");
    assert.equal(before[5].thumb, "css/thumbs/snakeclock.png");
    assert.equal(before[6].thumb, "css/thumbs/marioclock.png");
    assert.equal(before[7].thumb, "css/thumbs/gameoflifegame.png");
    assert.equal(before[8].thumb, "css/thumbs/dancemonkey.png");
    assert.equal(before[9].thumb, "css/thumbs/rexie.png");
    assert.equal(before[10].thumb, "css/thumbs/sunlightclock.png");
    assert.equal(before[10].description, "Sunlight clock: a sky that follows the real sun and moon over Melbourne, sunrise, clouds and birds by day, sunset, stars and moon phases at night");
    assert.equal(findProject("missing").id, "pacmanclock");

    const extra = {
        id: "extra",
        title: "Extra",
        description: "Registered from a test.",
        async start()
        {
            return { stop() {} };
        }
    };
    registerProject(extra);
    assert.equal(findProject("extra").title, "Extra");
    registerProject({
        id: "extra",
        title: "Extra again",
        description: "Replaced.",
        async start()
        {
            return { stop() {} };
        }
    });
    assert.equal(findProject("extra").title, "Extra again");
    assert.equal(listProjects().length, 12);
    assert.equal(listProjects()[0].id, "pacmanclock");
    assert.equal(listProjects()[1].id, "pongclock");
    assert.equal(listProjects()[2].id, "matrixclock");
    assert.equal(listProjects()[3].id, "tetrisclock");
    assert.equal(listProjects()[4].id, "plasmaclock");
    assert.equal(listProjects()[5].id, "snakeclock");
    assert.equal(listProjects()[6].id, "marioclock");
    assert.equal(listProjects()[7].id, "gameoflifegame");
    assert.equal(listProjects()[8].id, "dancemonkey");
    assert.equal(listProjects()[9].id, "rexie");
    assert.equal(listProjects()[10].id, "sunlightclock");
});
