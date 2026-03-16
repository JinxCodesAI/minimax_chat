import "./globals.css";
import Navbar from "./components/Navbar";

export const metadata = {
    title: "Yet Another Chat",
    description: "A local chat application powered by Minimax",
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body>
                <div className="top-banner">
                    This is demo, any data may disappear anytime, I will not share your conversations but I may review them to better understand how this app is being used. App uses minimax.io api with its own <a href="https://platform.minimax.io/protocol/terms-of-service" target="_blank" rel="noopener noreferrer" className="banner-link">terms of service</a>
                </div>
                <Navbar />
                <main className="app-content">
                    {children}
                </main>
            </body>
        </html>
    );
}
