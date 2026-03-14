import "./globals.css";

export const metadata = {
    title: "Minimax Chat",
    description: "A local chat application powered by Minimax",
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
