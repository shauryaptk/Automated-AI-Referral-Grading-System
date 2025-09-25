import React, { useState, useEffect } from 'react'
import { 
  LogOut, 
  Database, 
  Activity, 
  FileText, 
  Brain,
  Users,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  RefreshCw
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Request, MicroserviceLog, ExtractionLog, GradingLog } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { format } from 'date-fns'

interface DashboardStats {
  totalRequests: number
  activeRequests: number
  completedRequests: number
  failedRequests: number
}

const Dashboard: React.FC = () => {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState('overview')
  const [stats, setStats] = useState<DashboardStats>({
    totalRequests: 0,
    activeRequests: 0,
    completedRequests: 0,
    failedRequests: 0
  })
  const [requests, setRequests] = useState<Request[]>([])
  const [microserviceLogs, setMicroserviceLogs] = useState<MicroserviceLog[]>([])
  const [extractionLogs, setExtractionLogs] = useState<ExtractionLog[]>([])
  const [gradingLogs, setGradingLogs] = useState<GradingLog[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null)

  const fetchData = async () => {
    setLoading(true)
    try {
      // Fetch requests
      const { data: requestsData } = await supabase
        .from('requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)

      if (requestsData) {
        setRequests(requestsData)
        setStats(prev => ({ ...prev, totalRequests: requestsData.length }))
      }

      // Fetch microservice logs
      const { data: microserviceData } = await supabase
        .from('microservices')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500)

      if (microserviceData) {
        setMicroserviceLogs(microserviceData)
        // Calculate active and failed requests based on unique request IDs
        const uniqueActiveRequests = new Set(
          microserviceData
            .filter(log => log.status === '[ENTERING]')
            .map(log => log.request_id)
        ).size
        
        const uniqueFailedRequests = new Set(
          microserviceData
            .filter(log => log.status === '[FAILED]')
            .map(log => log.request_id)
        ).size
        
        const uniqueCompletedRequests = new Set(
          microserviceData
            .filter(log => log.status === '[LEAVING]')
            .map(log => log.request_id)
        ).size
        
        setStats(prev => ({ 
          ...prev, 
          activeRequests: uniqueActiveRequests,
          failedRequests: uniqueFailedRequests,
          completedRequests: uniqueCompletedRequests
        }))
      }

      // Fetch extraction logs
      const { data: extractionData } = await supabase
        .from('extraction')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)

      if (extractionData) {
        setExtractionLogs(extractionData)
      }

      // Fetch grading logs
      const { data: gradingData } = await supabase
        .from('grading')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)

      if (gradingData) {
        setGradingLogs(gradingData)
      }

    } catch (error) {
      console.error('Error fetching data:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
    
    // Set up real-time subscriptions
    const requestsSubscription = supabase
      .channel('requests')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'requests' },
        () => fetchData()
      )
      .subscribe()

    const microservicesSubscription = supabase
      .channel('microservices')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'microservices' },
        () => fetchData()
      )
      .subscribe()

    return () => {
      requestsSubscription.unsubscribe()
      microservicesSubscription.unsubscribe()
    }
  }, [])

  const getStatusColor = (status: string) => {
    switch (status) {
      case '[ENTERING]':
        return 'text-yellow-600 bg-yellow-100'
      case '[LEAVING]':
        return 'text-green-600 bg-green-100'
      case '[FAILED]':
        return 'text-red-600 bg-red-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case '[ENTERING]':
        return <Clock className="w-4 h-4" />
      case '[LEAVING]':
        return <CheckCircle className="w-4 h-4" />
      case '[FAILED]':
        return <XCircle className="w-4 h-4" />
      default:
        return <AlertCircle className="w-4 h-4" />
    }
  }

  const StatCard: React.FC<{ title: string; value: number; icon: React.ReactNode; color: string }> = 
    ({ title, value, icon, color }) => (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-600">{title}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
          <div className={`p-3 rounded-full ${color.replace('text-', 'bg-').replace('-600', '-100')}`}>
            {icon}
          </div>
        </div>
      </div>
    )

  const RequestDetails: React.FC<{ requestId: string }> = ({ requestId }) => {
    const requestLogs = microserviceLogs.filter(log => log.request_id === requestId)
    const requestExtraction = extractionLogs.find(log => log.request_id === requestId)
    const requestGrading = gradingLogs.find(log => log.request_id === requestId)

    return (
      <div className="space-y-4">
        <h3 className="text-lg font-medium text-gray-900">Request Details: {requestId}</h3>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">Microservice Flow</h4>
            <div className="space-y-2">
              {requestLogs.map((log) => (
                <div key={log.id} className="flex items-center space-x-2 text-sm">
                  {getStatusIcon(log.status)}
                  <span className="font-medium">{log.microservice}</span>
                  <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(log.status)}`}>
                    {log.status}
                  </span>
                  <span className="text-gray-500">
                    {format(new Date(log.created_at), 'HH:mm:ss')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">Extraction Data</h4>
            {requestExtraction ? (
              <div className="text-sm">
                <p className="text-gray-600">
                  Processed at: {format(new Date(requestExtraction.created_at), 'MMM dd, HH:mm:ss')}
                </p>
                <p className="text-gray-600 mt-2">
                  Data Length: {requestExtraction.clean_data?.length || 0} chars
                </p>
                <div className="mt-2 p-2 bg-gray-50 rounded text-xs max-h-32 overflow-y-auto">
                  {requestExtraction.clean_data?.substring(0, 200)}
                  {(requestExtraction.clean_data?.length || 0) > 200 && '...'}
                </div>
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No extraction data available</p>
            )}
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-medium text-gray-900 mb-2">Grading Results</h4>
            {requestGrading ? (
              <div className="text-sm">
                <p className="text-gray-600">
                  Model: <span className="font-medium">{requestGrading.model}</span>
                </p>
                <p className="text-gray-600">
                  Ruleset: <span className="font-medium">{requestGrading.ruleset || 'Default'}</span>
                </p>
                <p className="text-gray-600">
                  Processed at: {format(new Date(requestGrading.created_at), 'MMM dd, HH:mm:ss')}
                </p>
                <div className="mt-2 p-2 bg-gray-50 rounded text-xs max-h-32 overflow-y-auto">
                  {requestGrading.output?.substring(0, 300)}
                  {(requestGrading.output?.length || 0) > 300 && '...'}
                </div>
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No grading data available</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-3">
              <Database className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">Referral Admin Portal</h1>
            </div>
            <div className="flex items-center space-x-4">
              <button
                onClick={fetchData}
                className="flex items-center space-x-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                disabled={loading}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <Users className="w-4 h-4" />
                <span>{user?.email}</span>
              </div>
              <button
                onClick={signOut}
                className="flex items-center space-x-2 px-3 py-2 text-sm bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Total Requests"
            value={stats.totalRequests}
            icon={<FileText className="w-6 h-6" />}
            color="text-blue-600"
          />
          <StatCard
            title="Active Requests"
            value={stats.activeRequests}
            icon={<Activity className="w-6 h-6" />}
            color="text-yellow-600"
          />
          <StatCard
            title="Completed"
            value={stats.completedRequests}
            icon={<CheckCircle className="w-6 h-6" />}
            color="text-green-600"
          />
          <StatCard
            title="Failed"
            value={stats.failedRequests}
            icon={<XCircle className="w-6 h-6" />}
            color="text-red-600"
          />
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex">
              {[
                { id: 'overview', name: 'Overview', icon: Activity },
                { id: 'requests', name: 'Requests', icon: FileText },
                { id: 'extraction', name: 'Extraction Logs', icon: Database },
                { id: 'grading', name: 'Grading Logs', icon: Brain },
              ].map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center space-x-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                      activeTab === tab.id
                        ? 'border-blue-500 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.name}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex justify-center items-center py-12">
                <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">Recent Activity</h2>
                    <div className="space-y-4">
                      {microserviceLogs.slice(0, 10).map((log) => (
                        <div key={log.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                          <div className="flex items-center space-x-3">
                            {getStatusIcon(log.status)}
                            <span className="font-medium">{log.microservice}</span>
                            <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(log.status)}`}>
                              {log.status}
                            </span>
                          </div>
                          <div className="text-sm text-gray-500">
                            Request: {log.request_id} • {format(new Date(log.created_at), 'MMM dd, HH:mm:ss')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'requests' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">All Requests</h2>
                    {selectedRequestId ? (
                      <div>
                        <button
                          onClick={() => setSelectedRequestId(null)}
                          className="mb-4 text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          ← Back to requests list
                        </button>
                        <RequestDetails requestId={selectedRequestId} />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {requests.map((request) => (
                          <div
                            key={request.id}
                            className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 cursor-pointer transition-colors"
                            onClick={() => setSelectedRequestId(request.id)}
                          >
                            <div>
                              <span className="font-medium">Request {request.id}</span>
                            </div>
                            <div className="text-sm text-gray-500">
                              {format(new Date(request.created_at), 'MMM dd, yyyy HH:mm:ss')}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'extraction' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">Extraction Logs</h2>
                    <div className="space-y-4">
                      {extractionLogs.map((log) => (
                        <div key={log.id} className="p-4 bg-gray-50 rounded-lg">
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-medium">Request {log.request_id}</span>
                            <span className="text-sm text-gray-500">
                              {format(new Date(log.created_at), 'MMM dd, yyyy HH:mm:ss')}
                            </span>
                          </div>
                          <div className="text-sm text-gray-600">
                            Data length: {log.clean_data?.length || 0} characters
                          </div>
                          <div className="mt-2 p-2 bg-white rounded text-xs max-h-32 overflow-y-auto border">
                            {log.clean_data?.substring(0, 500)}
                            {(log.clean_data?.length || 0) > 500 && '...'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'grading' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-semibold text-gray-900">Grading Logs</h2>
                    <div className="space-y-4">
                      {gradingLogs.map((log) => (
                        <div key={log.id} className="p-4 bg-gray-50 rounded-lg">
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-medium">Request {log.request_id}</span>
                            <span className="text-sm text-gray-500">
                              {format(new Date(log.created_at), 'MMM dd, yyyy HH:mm:ss')}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-4 text-sm text-gray-600 mb-2">
                            <div>Model: <span className="font-medium">{log.model}</span></div>
                            <div>Ruleset: <span className="font-medium">{log.ruleset || 'Default'}</span></div>
                          </div>
                          <div className="mt-2 p-2 bg-white rounded text-xs max-h-40 overflow-y-auto border">
                            {log.output?.substring(0, 800)}
                            {(log.output?.length || 0) > 800 && '...'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default Dashboard