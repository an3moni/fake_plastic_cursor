result = [[]];

class Bot {
  constructor(bot_harness) {}
  enable() {}
  disable() {}
}

class BotHarness {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.bot_el = document.getElementById("bot");
  }
  canvasSizes() {
    return [document.body.offsetHeight, document.body.offsetWidth];
  }
  targetSizes() {
    return [parseInt(target.style.width), parseInt(target.style.height)];
  }
  targetPos() {
    return [parseInt(target.style.left), parseInt(target.style.top)];
  }
  getPos() {
    return [this.x, this.y];
  }
  click() {
    let p = this.getPos();
    let tx = p[0];
    let ty = p[1];
    if (
      this.x >= tx &&
      this.x <= tx + 20 &&
      this.y >= ty &&
      this.y <= ty + 20
    ) {
      target.click();
      return true;
    } else {
      return false;
    }
  }
  move(mx, my) {
    this.x += mx;
    this.y += my;
    window.onmousemove({ movementX: mx, movementY: my });
    this.bot_el.style.top = this.y + "px";
    this.bot_el.style.left = this.x + "px";
  }
}

function rand_betw(a, b) {
  return a + Math.random() * (b - a);
}

window.onmousemove = function (e) {
  result[result.length - 1].push([Date.now(), e.movementX, e.movementY]);
};
let min_button_distance = 100;
function spawnButton() {
  oldy = parseInt(target.style.top);
  oldx = parseInt(target.style.left);
  y = Math.floor(Math.random() * (document.body.offsetHeight - 20)) + 10;
  x = Math.floor(Math.random() * (document.body.offsetWidth - 20)) + 10;

  while (
    Math.sqrt((oldx - x) * (oldx - x) + (oldy - y) * (oldy - y)) <
    min_button_distance
  ) {
    y = Math.floor(Math.random() * (document.body.offsetHeight - 20)) + 10;
    x = Math.floor(Math.random() * (document.body.offsetWidth - 20)) + 10;
  }
  target.style.left = x + "px";
  target.style.top = y + "px";
}
window.onload = spawnButton;
target.onclick = function () {
  spawnButton();
  result.push([]);
};

window.botHandle = null;
bx = 0;
by = 0;
/*
Available bot properties:
- nudge_angle: randomly nudge angle
- nudge_step: randomly nudge step size
- nudge_time: randomly nudge time between steps
*/
let time_nudge_range = [1, 50];
let angle_nudge_range = [-1, 1];
let step_nudge_range = [2, 20];
function enableBot(botProperties = {}) {
  window.botProperties = botProperties;
  if (botProperties["nudge_time"] && botProperties["nudge_time"] == true) {
    window.botHandle = setTimeout(
      botMove,
      rand_betw(time_nudge_range[0], time_nudge_range[1]),
    );
  } else {
    window.botHandle = setInterval(botMove, 10);
  }
}
function disableBot() {
  if (botProperties["nudge_time"] && botProperties["nudge_time"] == true) {
    clearTimeout(window.botHandle);
  } else {
    clearInterval(window.botHandle);
  }
}
let botStep = 10;
function botMove() {
  if (
    window.botProperties["nudge_step"] &&
    window.botProperties["nudge_step"] == true
  ) {
    botStep = rand_betw(step_nudge_range[0], step_nudge_range[1]);
  }
  ty = parseInt(target.style.top);
  tx = parseInt(target.style.left);

  if (
    bx >= tx - botStep &&
    bx <= tx + 20 + botStep &&
    by >= ty - botStep &&
    by <= ty + 20 + botStep
  ) {
    target.click();
  } else {
    angle = Math.atan2(ty - by, tx - bx);
    if (
      window.botProperties["nudge_angle"] &&
      window.botProperties["nudge_angle"] == true
    ) {
      angle += rand_betw(angle_nudge_range[0], angle_nudge_range[1]);
    }
    sx = botStep * Math.cos(angle);
    sy = botStep * Math.sin(angle);
    window.onmousemove({ movementX: sx, movementY: sy });
    bx += sx;
    by += sy;
    bot.style.left = bx + "px";
    bot.style.top = by + "px";
  }
  if (
    window.botProperties["nudge_time"] &&
    window.botProperties["nudge_time"] == true
  ) {
    clearTimeout(window.botHandle);
    window.botHandle = setTimeout(
      botMove,
      rand_betw(time_nudge_range[0], time_nudge_range[1]),
    );
  }
}
