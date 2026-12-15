import SwiftUI

@main
struct IronPawArenaApp: App {
    var body: some Scene {
        WindowGroup {
            GameContainerView()
                .ignoresSafeArea()
                .preferredColorScheme(.dark)
                .statusBarHidden(false)
        }
    }
}

struct GameContainerView: View {
    var body: some View {
        ZStack {
            Color(red: 0.03, green: 0.04, blue: 0.07)
                .ignoresSafeArea()
            GameWebView()
                .ignoresSafeArea()
        }
    }
}
