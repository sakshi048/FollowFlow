import '@fontsource-variable/inter'
import '@fontsource-variable/plus-jakarta-sans'
import './globals.css'
import Provider from '../components/provider'
export const metadata={title:'FollowFlow 360'}
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body><Provider>{children}</Provider></body></html>
}
