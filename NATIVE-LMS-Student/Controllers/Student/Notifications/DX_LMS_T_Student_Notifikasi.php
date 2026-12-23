<?php
// Renders the notification inbox shell; records are fetched client-side via DX_LMS_M_Notifications_Client.js.
class DX_LMS_T_Student_Notifikasi extends DX_LMS_M_Controller
{
    // Renders the notification center shell with current sidebar stats.
    public function index()
    {
        startAppSession();

        // Notification records are loaded from the shared authenticated API client.
        $notifications = [];
        $stats = DX_LMS_M_Student_Data::getStats();

        $data = [
            'active_tab' => 'notifikasi',
            'notifications' => $notifications,
            'stats' => $stats,
        ];

        $this->view('DX_LMS_T_Student_Notifikasi', $data);
    }
}
