class FpcCaptcha {
  constructor(parent, positions, properties = {}) {
    this.btn = document.createElement("button");
    this.btn.innerHTML = "I'm not a robot";
    this.btn.style.position = "relative";
    this.btn.id = "fpc_btn";
    parent.appendChild(this.btn);
    this.status = 0;
    this.verifyPath = properties["verifyPath"] || "/widget-verify";

    this.positions = positions;

    this.bs = properties["boxSize"] || 20;
    this.widgetSize = properties["widgetSize"] || 300;

    this.widgetbox = document.createElement("canvas");
    this.btn.appendChild(this.widgetbox);
    this.widgetbox.style.display = "none";
    this.widgetbox.style.position = "absolute";
    this.widgetbox.id = "fpc_widgetbox";
    this.widgetbox.style.border = "solid 3px";
    this.widgetbox.width = this.widgetSize;
    this.widgetbox.height = this.widgetSize;
    this.widgetbox.style.height = this.widgetSize + "px";
    this.widgetbox.style.width = this.widgetSize + "px";

    document.body.addEventListener("click", (e) => {
      if (
        fpc_widgetbox.style.display != "none" &&
        e.target.id != "fpc_btn" &&
        e.target.id != "fpc_widgetbox"
      ) {
        fpc_widgetbox.style.display = "none";
      }
    });

    this.ctx = this.widgetbox.getContext("2d");
    this.movements = [[]];
    this.bx = this.positions[0][0] * ((this.widgetSize - this.bs) / 100);
    this.by = this.positions[0][1] * ((this.widgetSize - this.bs) / 100);
    this.ctx.clearRect(0, 0, this.widgetSize, this.widgetSize);
    this.ctx.fillRect(this.bx, this.by, this.bs, this.bs);
    this.btn.onclick = this.displayWidgetBox;

    this.widgetbox.parentCaptcha = this;

    this.widgetbox.onmousemove = function (e) {
      let t = e.target.parentCaptcha;
      let cx = e.offsetX;
      let cy = e.offsetY;
      t.movements[t.movements.length - 1].push([
        Date.now(),
        e.movementX,
        e.movementY,
      ]);
      if (cx > t.bx && cx < t.bx + t.bs && cy > t.by && cy < t.by + t.bs) {
        t.widgetbox.style.cursor = "pointer";
      } else {
        t.widgetbox.style.cursor = "default";
      }
    };
    this.widgetbox.onclick = function (e) {
      let t = e.target.parentCaptcha;
      let cx = e.offsetX;
      let cy = e.offsetY;
      if (cx > t.bx && cx < t.bx + t.bs && cy > t.by && cy < t.by + t.bs) {
        if (t.movements.length < t.positions.length) {
          t.movements.push([]);

          t.bx =
            t.positions[t.movements.length - 1][0] *
            ((t.widgetSize - t.bs) / 100);
          t.by =
            t.positions[t.movements.length - 1][1] *
            ((t.widgetSize - t.bs) / 100);
          t.ctx.clearRect(0, 0, t.widgetSize, t.widgetSize);
          t.ctx.fillRect(t.bx, t.by, t.bs, t.bs);
        } else {
          t.verify();
        }
      }
    };
  }
  displayWidgetBox(e) {
    if (e.target.id == "fpc_btn") {
      e.target.children[0].style.display = "block";
    }
  }
  async verify() {
    let resp = await (
      await fetch(this.verifyPath, {
        method: "POST",
        body: JSON.stringify({
          movements: this.movements,
          size: [this.widgetSize, this.bs],
        }),
        headers: {
          "Content-Type": "application/json",
        },
      })
    ).text();
    console.log(resp);
    this.movements = [[]];
    this.bx = this.positions[0][0] * ((this.widgetSize - this.bs) / 100);
    this.by = this.positions[0][1] * ((this.widgetSize - this.bs) / 100);
    this.ctx.clearRect(0, 0, this.widgetSize, this.widgetSize);
    this.ctx.fillRect(this.bx, this.by, this.bs, this.bs);
    this.widgetbox.style.display = "none";
    if (parseFloat(resp) > 0) {
      this.status = 1;
      alert("Verification successful, you can now access the human-only pages");
    } else {
      this.status = -1;
      alert("Bip-bop, you look like a robot: " + resp);
    }
  }
}
