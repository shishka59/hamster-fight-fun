import SwiftUI
import WebKit
import UIKit

final class HapticsBridge: NSObject, WKScriptMessageHandler {
    private let lightGen = UIImpactFeedbackGenerator(style: .light)
    private let heavyGen = UIImpactFeedbackGenerator(style: .heavy)

    override init() {
        super.init()
        lightGen.prepare()
        heavyGen.prepare()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard message.name == "haptics" else { return }
        let style = (message.body as? String) ?? "light"
        DispatchQueue.main.async {
            if style == "heavy" {
                self.heavyGen.impactOccurred()
                self.heavyGen.prepare()
            } else {
                self.lightGen.impactOccurred()
                self.lightGen.prepare()
            }
        }
    }
}

struct GameWebView: UIViewRepresentable {
    func makeCoordinator() -> HapticsBridge {
        HapticsBridge()
    }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        contentController.add(context.coordinator, name: "haptics")

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 0.03, green: 0.04, blue: 0.07, alpha: 1.0)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false

        if let indexURL = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") {
            let webDir = indexURL.deletingLastPathComponent()
            webView.loadFileURL(indexURL, allowingReadAccessTo: webDir)
        }

        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
