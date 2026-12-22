/** Each page fades in when it arrives. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="enter">{children}</div>
}
