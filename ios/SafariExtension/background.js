// Safari hands a native message only from here, not from a content script.
browser.runtime.onMessage.addListener((page) => browser.runtime.sendNativeMessage("application.id", page));
