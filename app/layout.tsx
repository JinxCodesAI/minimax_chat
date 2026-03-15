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
                <Navbar />
                {children}
            </body>
        </html>
    );
}
