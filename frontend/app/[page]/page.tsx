import {livePages} from '@followflow/shared'
import {notFound} from 'next/navigation'
import Auth from '../../components/auth'
import Shell from '../../components/shell'
export default async function Page({params}:{params:Promise<{page:string}>}){
 const {page}=await params
 if(['accept-invite','login','forgot-password','reset-password'].includes(page))return <Auth key={page} page={page}/>
 if(!livePages.includes(page))notFound()
 return <Shell page={page}/>
}
