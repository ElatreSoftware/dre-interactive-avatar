/**
 * The avatar widget loader.
 *
 *   <script src="https://widget.example/embed.js" data-embed-key="pk_..." async></script>
 *
 * This file runs on someone else's page, so it holds two rules above all
 * others: never throw, and never touch anything it did not create. A customer
 * whose checkout breaks will not care which script was at fault.
 */
(function () {
  "use strict";

  var WIDGET_SOURCE = "dre-widget";
  var HOST_SOURCE = "dre-host";
  var VERSION = 1;

  var LAYOUTS = {
    collapsed: { width: 96, height: 96 },
    notice: { width: 320, height: 200 },
    // Larger than it needs to be for layout. LiveKit's adaptive streaming
    // picks a simulcast layer from the rendered size of the video element, so
    // a bigger frame is literally a sharper picture.
    expanded: { width: 480, height: 760 },
    // A call minimised to a small player, dragged anywhere on the page.
    mini: { width: 232, height: 328 },
  };
  // The smallest panel a visitor may resize to; the largest is the window less a margin.
  var MIN_PANEL = { width: 360, height: 480 };
  var TRANSITION = "width 220ms cubic-bezier(0.22,1,0.36,1), height 220ms cubic-bezier(0.22,1,0.36,1)";

  var script = document.currentScript;
  // `async` without `currentScript` means we cannot find our own config.
  // Nothing to do but leave the page alone.
  if (!script) return;

  var embedKey = script.getAttribute("data-embed-key");
  if (!embedKey) {
    console.error("[avatar-widget] missing data-embed-key on the script tag");
    return;
  }

  var position = script.getAttribute("data-position") || "bottom-right";
  // data-panel="tall": the open call is a side panel the full height of the window.
  var tallPanel = script.getAttribute("data-panel") === "tall";
  // data-top="96": the tall panel stops this far below the top of the window, so it never covers the page's own
  // top bar (search, language, account). The page can change it later (DreWidget.setTop).
  var panelTop = Math.max(0, Number(script.getAttribute("data-top")) || 0);
  // data-launcher="none": no corner button; the page opens the widget itself (DreWidget.open).
  var noLauncher = script.getAttribute("data-launcher") === "none";
  var openChangeHandler = null;
  var userId = script.getAttribute("data-user-id") || null;

  // The host that served this file is the host that serves the widget, so
  // there is no origin to configure and copying the tag to staging just works.
  var widgetOrigin;
  try {
    widgetOrigin = new URL(script.src).origin;
  } catch (error) {
    console.error("[avatar-widget] could not resolve the widget origin", error);
    return;
  }

  // Already mounted: a second copy of the tag is a no-op, not a second widget.
  if (window.DreWidget) return;

  var iframe = document.createElement("iframe");
  // The tall panel's stand-in while its frame is still loading: the panel's own shape and navy, shimmering. Gone
  // for good at the frame's "ready".
  var placeholder = null;
  // Asked to open and not yet showing the open panel.
  var awaitingPanel = false;
  var currentLayout = "collapsed";
  var isReady = false;
  var queued = [];
  // Where the visitor is (setContext), said again whenever the widget (re)announces itself.
  var lastContext = null;
  // The page's own way to open one of its pages for the agent (onNavigate).
  var navigateHandler = null;
  // The panel's size once the visitor has resized it, and where they left the mini player.
  var customSize = null;
  var miniPosition = null;
  var dragOrigin = null;

  function placeInCorner(style) {
    var vertical = position.indexOf("top") === 0 ? "top" : "bottom";
    var horizontal = position.indexOf("left") > -1 ? "left" : "right";
    style[vertical] = "0px";
    style[horizontal] = "0px";
    style[vertical === "top" ? "bottom" : "top"] = "auto";
    style[horizontal === "left" ? "right" : "left"] = "auto";
  }

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  // The tall panel's frame: from panelTop (less the panel's own 16px inset) to the bottom of the window.
  function tallHeight(viewportHeight) {
    return panelTop ? Math.max(MIN_PANEL.height, viewportHeight - Math.max(0, panelTop - 16)) : viewportHeight - 32;
  }

  function applyLayout(layout) {
    var previous = currentLayout;
    currentLayout = LAYOUTS[layout] ? layout : "collapsed";
    // Opening and closing: the frame takes its new size at once, because the panel inside animates itself in and
    // out. Growing the frame at the same time made the panel jump. Only moves between open sizes are animated.
    var snap = !dragOrigin && previous !== currentLayout && (previous === "collapsed" || currentLayout === "collapsed");
    if (snap) {
      iframe.style.transition = "none";
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (!dragOrigin) iframe.style.transition = TRANSITION;
        });
      });
    }
    var size = LAYOUTS[currentLayout];
    var width = size.width;
    var height = size.height;
    var viewportWidth = window.innerWidth || width;
    var viewportHeight = window.innerHeight || height;

    if (currentLayout === "expanded") {
      // Below 640px there is no room for a floating panel; take the screen.
      if (viewportWidth < 640 || viewportHeight < 640) {
        width = viewportWidth < 640 ? viewportWidth : Math.min(width, viewportWidth - 32);
        height = viewportHeight < 640 ? viewportHeight : Math.min(height, viewportHeight - 32);
      } else if (customSize) {
        width = clamp(customSize.width, MIN_PANEL.width, viewportWidth - 16);
        height = clamp(customSize.height, MIN_PANEL.height, viewportHeight - 16);
      } else {
        width = Math.min(width, viewportWidth - 32);
        height = tallPanel ? tallHeight(viewportHeight) : Math.min(height, viewportHeight - 32);
      }
    }

    if (currentLayout === "mini" && miniPosition) {
      iframe.style.left = clamp(miniPosition.left, 0, Math.max(0, viewportWidth - width)) + "px";
      iframe.style.top = clamp(miniPosition.top, 0, Math.max(0, viewportHeight - height)) + "px";
      iframe.style.right = "auto";
      iframe.style.bottom = "auto";
    } else {
      placeInCorner(iframe.style);
    }

    iframe.style.width = width + "px";
    iframe.style.height = height + "px";
    // Without a launcher, the closed widget takes no room and catches no clicks; it stays loaded.
    iframe.style.visibility = noLauncher && currentLayout === "collapsed" ? "hidden" : "";
    if (currentLayout !== "collapsed") awaitingPanel = false;
    showPlaceholder();
  }

  function showPlaceholder() {
    if (!placeholder) return;
    if (!awaitingPanel) {
      // Faded out, not dropped, so the panel appears from under it rather than after a blink of the page.
      placeholder.style.opacity = "0";
      return;
    }
    // The open panel's size (applyLayout, "expanded").
    var viewportWidth = window.innerWidth || 480;
    var viewportHeight = window.innerHeight || 760;
    var small = viewportWidth < 640 || viewportHeight < 640;
    var width = small && viewportWidth < 640 ? viewportWidth : Math.min(customSize ? customSize.width : 480, viewportWidth - 32);
    var height = small && viewportHeight < 640 ? viewportHeight : customSize ? Math.min(customSize.height, viewportHeight - 16) : tallHeight(viewportHeight);
    // The panel sits 16px inside the frame (AvatarIntro).
    placeInCorner(placeholder.style);
    var vertical = position.indexOf("top") === 0 ? "top" : "bottom";
    var horizontal = position.indexOf("left") > -1 ? "left" : "right";
    placeholder.style[vertical] = "16px";
    placeholder.style[horizontal] = "16px";
    placeholder.style.width = Math.max(0, width - 32) + "px";
    placeholder.style.height = Math.max(0, height - 32) + "px";
    placeholder.style.opacity = "1";
  }

  function makePlaceholder() {
    var css = document.createElement("style");
    css.textContent =
      "@keyframes dre-shimmer{from{background-position:150% 0}to{background-position:-50% 0}}" +
      ".dre-ph{position:fixed;z-index:2147483001;opacity:0;transition:opacity 200ms ease;box-sizing:border-box;overflow:hidden;" +
      "border-radius:24px;background:#16152d;box-shadow:0 25px 50px -12px rgba(0,0,0,.35);pointer-events:none}" +
      ".dre-ph i{position:absolute;display:block;border-radius:16px;background:linear-gradient(90deg," +
      "rgba(255,255,255,.06) 25%,rgba(255,255,255,.16) 50%,rgba(255,255,255,.06) 75%);background-size:200% 100%;" +
      "animation:dre-shimmer 1.4s linear infinite}" +
      "@media (prefers-reduced-motion:reduce){.dre-ph i{animation:none}}";
    document.head.appendChild(css);
    placeholder = document.createElement("div");
    placeholder.className = "dre-ph";
    placeholder.setAttribute("aria-hidden", "true");
    // Title pill and close, then the heading, three questions and the message box, as on the panel.
    var bars = [
      "top:20px;left:20px;width:120px;height:36px;border-radius:999px",
      "top:20px;right:20px;width:36px;height:36px;border-radius:999px",
      "bottom:300px;left:24px;width:62%;height:28px",
      "bottom:264px;left:24px;width:30%;height:14px",
      "bottom:196px;left:24px;right:24px;height:52px",
      "bottom:136px;left:24px;right:24px;height:52px",
      "bottom:76px;left:24px;right:24px;height:52px",
      "bottom:16px;left:16px;right:16px;height:48px;border-radius:999px",
    ];
    for (var i = 0; i < bars.length; i++) {
      var bar = document.createElement("i");
      bar.style.cssText = bars[i];
      placeholder.appendChild(bar);
    }
    document.body.appendChild(placeholder);
  }

  function send(message) {
    if (!iframe.contentWindow) return;
    iframe.contentWindow.postMessage(message, widgetOrigin);
  }

  /**
   * Said on the frame's `load` and again whenever the widget announces itself.
   *
   * Those two race: `load` can fire before React has mounted a listener
   * inside, in which case the first hello is shouted into an empty room. The
   * widget's `ready` is an announcement, not an answer — it is never sent in
   * reply to a hello — so greeting again here cannot start a ping-pong.
   */
  function greet() {
    var hello = { source: HOST_SOURCE, v: VERSION, type: "hello" };
    if (userId) hello.userId = userId;
    // The widget's own `window.innerWidth` is the size of its 96px frame, so
    // left to itself it would record every desktop visitor as a phone.
    hello.viewport = { width: window.innerWidth, height: window.innerHeight };
    send(hello);
  }

  function handleMessage(event) {
    if (event.origin !== widgetOrigin) return;
    if (!iframe.contentWindow || event.source !== iframe.contentWindow) return;

    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.source !== WIDGET_SOURCE || data.v !== VERSION) return;

    switch (data.type) {
      case "ready":
        // It has a listener now; whatever we said at `load` may have been
        // said to nobody.
        greet();
        break;
    }

    switch (data.type) {
      case "ready":
        isReady = true;
        while (queued.length) send(queued.shift());
        if (lastContext) send({ source: HOST_SOURCE, v: VERSION, type: "context", context: lastContext });
        break;
      case "navigate":
        answerNavigate(data);
        break;
      case "opened":
      case "closed":
        if (openChangeHandler) {
          try {
            openChangeHandler(data.type === "opened");
          } catch (error) {
            console.warn("[avatar-widget] onOpenChange handler failed", error);
          }
        }
        break;
      case "resize":
        applyLayout(data.layout);
        break;
      case "drag":
        applyDrag(data);
        break;
      case "error":
        console.warn("[avatar-widget] " + String(data.message));
        break;
    }
  }

  /**
   * The agent asked to open one of this site's pages. Only a page that called
   * onNavigate can say yes; everyone else's answer is no. The handler may
   * return a boolean, a string to tell the agent, or a promise of either.
   */
  function answerNavigate(data) {
    var id = typeof data.id === "string" ? data.id : "";
    var path = typeof data.path === "string" ? data.path : "";
    var section = typeof data.section === "string" ? data.section : undefined;
    function reply(ok, result) {
      send({ source: HOST_SOURCE, v: VERSION, type: "navigated", id: id, ok: ok, result: String(result) });
    }
    if (!navigateHandler) return reply(false, "This site does not let the assistant open pages.");
    try {
      Promise.resolve(navigateHandler(path, section)).then(
        function (answer) {
          if (answer === false) reply(false, "The page could not be opened.");
          else reply(true, typeof answer === "string" ? answer : "opened");
        },
        function (error) {
          reply(false, (error && error.message) || "The page could not be opened.");
        },
      );
    } catch (error) {
      reply(false, (error && error.message) || "The page could not be opened.");
    }
  }

  /**
   * The visitor drags inside the widget; the frame follows. dx and dy are screen distances since the drag started, so
   * they stay right while the frame moves under the pointer. Move is for the mini player, resize for the panel (its
   * handle is on the corner away from the page's edge).
   */
  function applyDrag(data) {
    var dx = Number(data.dx);
    var dy = Number(data.dy);
    if (!isFinite(dx) || !isFinite(dy)) return;
    if (data.phase === "start" || !dragOrigin) {
      var rect = iframe.getBoundingClientRect();
      dragOrigin = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      iframe.style.transition = "none";
    }
    if (data.mode === "move" && currentLayout === "mini") {
      miniPosition = { left: dragOrigin.left + dx, top: dragOrigin.top + dy };
      applyLayout("mini");
    } else if (data.mode === "resize" && currentLayout === "expanded") {
      var fromLeft = position.indexOf("left") > -1;
      var fromTop = position.indexOf("top") === 0;
      customSize = {
        width: dragOrigin.width + (fromLeft ? dx : -dx),
        height: dragOrigin.height + (fromTop ? dy : -dy),
      };
      applyLayout("expanded");
    }
    if (data.phase === "end") {
      dragOrigin = null;
      iframe.style.transition = TRANSITION;
    }
  }

  function onViewportResize() {
    applyLayout(currentLayout);
  }

  function request(type) {
    var message = { source: HOST_SOURCE, v: VERSION, type: type };
    if (isReady) send(message);
    else queued.push(message);
  }

  function mount() {
    iframe.src =
      widgetOrigin +
      "/embed/" +
      encodeURIComponent(embedKey) +
      "?o=" +
      encodeURIComponent(window.location.origin);
    iframe.title = "Avatar assistant";
    // Without this, a cross-origin frame gets no microphone — and the failure
    // looks exactly like the visitor clicking "Block".
    iframe.setAttribute("allow", "microphone; autoplay; clipboard-write");
    iframe.setAttribute("frameborder", "0");
    iframe.setAttribute("scrolling", "no");

    var style = iframe.style;
    style.position = "fixed";
    style.border = "0";
    style.zIndex = "2147483000";
    style.background = "transparent";
    style.colorScheme = "normal";
    style.transition = TRANSITION;
    placeInCorner(style);
    if (tallPanel) makePlaceholder();
    applyLayout("collapsed");

    iframe.addEventListener("load", greet);
    document.body.appendChild(iframe);
  }

  function destroy() {
    window.removeEventListener("message", handleMessage);
    window.removeEventListener("resize", onViewportResize);
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    if (placeholder && placeholder.parentNode) placeholder.parentNode.removeChild(placeholder);
    try {
      delete window.DreWidget;
    } catch {
      window.DreWidget = undefined;
    }
  }

  try {
    window.addEventListener("message", handleMessage);
    window.addEventListener("resize", onViewportResize);

    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount);

    window.DreWidget = {
      open: function () {
        // The stand-in only while the frame is still loading: once it is ready the panel opens at once, and a
        // full-size navy block flashing before it was the glitch.
        if (currentLayout === "collapsed" && !isReady) {
          awaitingPanel = true;
          showPlaceholder();
          // Never left up if the frame cannot load at all.
          setTimeout(function () {
            awaitingPanel = false;
            showPlaceholder();
          }, 15000);
        }
        request("open");
      },
      close: function () {
        awaitingPanel = false;
        showPlaceholder();
        request("close");
      },
      /** Where the tall panel starts, in pixels from the top of the window (data-top). */
      setTop: function (top) {
        var value = Math.max(0, Number(top) || 0);
        if (value === panelTop) return;
        panelTop = value;
        if (currentLayout === "expanded") applyLayout("expanded");
      },
      /** Where the visitor is: { lang, pageTitle, pagePath }. Used only by keys that ask for it. */
      setContext: function (context) {
        if (!context || typeof context !== "object") return;
        lastContext = {
          lang: typeof context.lang === "string" ? context.lang : undefined,
          pageTitle: typeof context.pageTitle === "string" ? context.pageTitle : undefined,
          pagePath: typeof context.pagePath === "string" ? context.pagePath : undefined,
        };
        if (isReady) send({ source: HOST_SOURCE, v: VERSION, type: "context", context: lastContext });
      },
      /** Lets the agent open this site's pages: fn(path, section) → true / false / a message, or a promise of one. section: the title of a part of the page to show, when the agent names one. */
      onNavigate: function (fn) {
        navigateHandler = typeof fn === "function" ? fn : null;
      },
      /** Told true when the widget opens and false when it closes. */
      onOpenChange: function (fn) {
        openChangeHandler = typeof fn === "function" ? fn : null;
      },
      /** Ends any call and takes the widget off the page until show(). */
      hide: function () {
        request("close");
        awaitingPanel = false;
        showPlaceholder();
        iframe.style.display = "none";
      },
      show: function () {
        iframe.style.display = "";
      },
      destroy: destroy,
    };
  } catch (error) {
    // An exception here is an exception on the customer's page.
    console.error("[avatar-widget] failed to mount", error);
  }
})();
